#!/usr/bin/env node
// Measures whether a model-invoked skill fires on its trigger queries, with
// the real skill installed as a skill beside its neighbouring skills, and
// keeps the result in the skill's evals/ledger.jsonl. Replaces skill-creator's
// scripts/run_eval.py and scripts/run_loop.py (Apache 2.0, changed: rewritten
// in Node on claude plugin eval, with a positive control, per-query 2-of-3
// scoring, routing below the recall plateau, and rewrites only on request).
//
//   node trigger-eval.mjs <skill-dir> --model <m> --max-cost-usd <usd> [--queries <file>]
//     [--runs 3] [--judge-model <m>] [--append] [--json]
//     [--rewrite] [--dry-run]
//
// The queries are evals/triggers.json: { control, queries: [{ id, query,
// should_trigger }], fresh: [...] }. Each query is a case of a temporary
// skills-directory plugin holding the skill and its neighbours, run under
// --ablation none: its `tool_used: Skill` grader says whether the skill
// fired anywhere in the run (SC-25), its regex grader over the trace whether
// it was the first action. The control runs first, three times; fewer than
// three triggers stop the eval with no scores (SC-28). A query triggers when
// 2 of its 3 runs do (SC-40). A run ends at the case's cap, 6 turns or 120
// seconds: claude plugin eval can't stop at the first Skill call, so the cap
// stands in for that early stop (SC-43, design "The runner (Q-3)").
//
// Below 0.6 recall it recommends routing (SC-30). With --rewrite, and only
// then, it tries at most two new descriptions on a 60/40 split, keeps the
// higher validation accuracy, the earlier on a tie, and puts the result on
// record only from fresh queries (SC-29, SC-41, SC-42); it never edits
// SKILL.md, but prints the change as a diff to accept.
//
// Exits 1 when the control fails or the eval can't run, 2 on a usage error.
// Never prompts. Needs Node 22 or newer and nothing else. The functions are
// exported for trigger-eval.test.mjs (node --test).

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { improveDescription } from "./improve-description.mjs";
import { buildPlugin, CLI, detectRunner, nextIteration, runPluginEval, skillName, traceTokens, WRITING_SKILLS } from "./runner.mjs";
import { casesHash, contentFiles, contentHash, hashFiles, hashOf, neighbourHash, neighboursOf, readScope, readSkill } from "./skill.mjs";

export const USAGE = `usage: trigger-eval.mjs <skill-dir> --model <model> --max-cost-usd <usd> [options]

Runs the positive control three times, then every query in evals/triggers.json
three times, with the skill installed as a skill beside its neighbours, and
reports precision, recall and the first-action rate. Below 0.6 recall it
recommends routing. Needs Claude Code's CLI (claude plugin eval).

  --model <m>            model under test, recorded in the ledger entry (required)
  --max-cost-usd <usd>   cost ceiling for the whole eval, at list price (required)
  --queries <file>       the queries (default: evals/triggers.json)
  --runs <n>             runs per query (default 3)
  --judge-model <m>      judge model (no judge grader is used; recorded only)
  --append               append the result to evals/ledger.jsonl
  --rewrite              try up to two new descriptions (only when the user asks)
  --dry-run              build the plugin and print the calls; run nothing
  --json                 print JSON instead of the report
  --help                 show this help`;

export const MAX_TURNS = 6;
export const TIMEOUT_SECONDS = 120;
export const RUNS = 3;
export const PLATEAU = 0.6;
export const MAX_REWRITES = 2;
export const FRESH_POSITIVE = 6;
export const FRESH_NEGATIVE = 4;

// --- the cases --------------------------------------------------------------------------

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The `input_match` of the Skill grader: the skill by name, with or without a plugin prefix. */
export const skillInput = (name) => `"skill"\\s*:\\s*"(?:[\\w-]+:)?${escapeRe(name)}"`;

/**
 * A regex over a run's trace that matches when the run's first tool call is
 * the skill. It allows for JSON-escaped quotes, since the docs say a trace
 * grader sees `\"`.
 */
export function firstActionPattern(name) {
  const q = '\\\\?"';
  const key = (k) => `${q}${k}${q}`;
  const toolUse = `${key("type")}:${key("tool_use")}`;
  return `^(?:(?!${toolUse})[\\s\\S])*${toolUse},${key("id")}:${q}[^"\\\\]*${q},${key("name")}:${key("Skill")},${key("input")}:\\{${key("skill")}:${q}(?:[\\w-]+:)?${escapeRe(name)}${q}`;
}

const yamlString = (s) => `'${s.replace(/'/g, "''")}'`;

/** The files of one trigger case: prompt.md with the cap, and its two graders. */
export function triggerCase(name, query) {
  return {
    "prompt.md": `---\nmax_turns: ${MAX_TURNS}\ntimeout_seconds: ${TIMEOUT_SECONDS}\nallowed_tools: [Read, Glob, Grep, Skill]\n---\n\n${query}\n`,
    "graders/skill-fired.md": `---\ntype: tool_used\ntool: Skill\ninput_match: ${yamlString(skillInput(name))}\n---\n`,
    "graders/first-action.md": `---\ntype: regex\ntarget: trace\npattern: ${yamlString(firstActionPattern(name))}\n---\n`,
  };
}

/** The positive control's prompt: the user names the skill. */
export const controlPrompt = (name, task) => `Use the ${name} skill to ${task}`;

/** The queries file, with ids and defaults; throws when it can't be used. */
export function readQueries(path, name) {
  if (!existsSync(path)) throw new Error(`no ${path}: write at least 8 should-trigger and 8 near-miss queries (references/routing.md)`);
  const doc = JSON.parse(readFileSync(path, "utf8"));
  const norm = (list, prefix) => (list ?? []).map((q, i) => ({ id: q.id ?? `${prefix}${String(i + 1).padStart(2, "0")}`, query: q.query, should_trigger: q.should_trigger !== false }));
  const queries = norm(doc.queries, "q");
  const firstPositive = queries.find((q) => q.should_trigger)?.query ?? "help with this";
  return {
    control: doc.control ?? controlPrompt(name, firstPositive.charAt(0).toLowerCase() + firstPositive.slice(1)),
    queries,
    fresh: norm(doc.fresh, "f"),
  };
}

// --- scoring --------------------------------------------------------------------------

/**
 * Whether a recorded trace called the skill anywhere, and whether that was its
 * first tool call: { called, first }, from the trace's JSON lines.
 */
export function skillInTrace(text, name) {
  const isSkill = (b) => b.name === "Skill" && new RegExp(`^(?:[\\w-]+:)?${escapeRe(name)}$`).test(String(b.input?.skill ?? ""));
  let first = null;
  let called = false;
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    const e = JSON.parse(line);
    for (const b of e.type === "assistant" && Array.isArray(e.message?.content) ? e.message.content : []) {
      if (b.type !== "tool_use") continue;
      if (first === null) first = isSkill(b);
      if (isSkill(b)) called = true;
    }
  }
  return { called, first: first === true };
}

/**
 * Each run of a case: { triggered, first, error } from its graders, or from
 * its trace when a grader is missing and the trace is still there.
 */
export function runsOfCase(c, name = null) {
  return (c.arms.with ?? []).map((r) => {
    const g = Object.fromEntries(r.graders.map((x) => [x.name, x.passed === true]));
    let fromTrace = null;
    if ((!("skill-fired" in g) || !("first-action" in g)) && name && r.tracePath && existsSync(r.tracePath)) fromTrace = skillInTrace(readFileSync(r.tracePath, "utf8"), name);
    return {
      triggered: "skill-fired" in g ? g["skill-fired"] : fromTrace?.called === true,
      first: "first-action" in g ? g["first-action"] : fromTrace?.first === true,
      error: r.error ?? null,
    };
  });
}

/** True when a query triggered: 2 of 3 runs, or two thirds of another count (SC-40). */
export const triggered = (triggers, runs) => runs > 0 && triggers * 3 >= runs * 2;

/** What the positive control's triggers mean; only 3 of 3 lets scores through (SC-28). */
export function controlOutcome(triggers, runs = RUNS) {
  if (triggers >= runs) return { ok: true, message: `positive control: ${triggers}/${runs}` };
  if (triggers === 0) {
    return { ok: false, message: `positive control: 0/${runs}: harness cannot detect this skill; no scores` };
  }
  return {
    ok: false,
    message: `positive control: ${triggers}/${runs}: harness detects this skill, but explicit invocation is flaky; no scores (check the cap, the model or the control prompt)`,
  };
}

/** Per query: { id, should_trigger, triggers, firsts, runs, triggered }. */
export function scoreQueries(result, queries, name = null) {
  const byName = new Map(result.cases.map((c) => [c.name, c]));
  return queries.map((q) => {
    const runs = byName.has(q.id) ? runsOfCase(byName.get(q.id), name) : [];
    const triggers = runs.filter((r) => r.triggered).length;
    return { id: q.id, should_trigger: q.should_trigger, triggers, firsts: runs.filter((r) => r.triggered && r.first).length, runs: runs.length, triggered: triggered(triggers, runs.length) };
  });
}

/** Precision and recall per query, the first-action rate per positive run, and accuracy. */
export function metricsOf(scored) {
  const pos = scored.filter((q) => q.should_trigger);
  const neg = scored.filter((q) => !q.should_trigger);
  const tp = pos.filter((q) => q.triggered).length;
  const fp = neg.filter((q) => q.triggered).length;
  const firsts = pos.reduce((s, q) => s + q.firsts, 0);
  const posRuns = pos.reduce((s, q) => s + q.runs, 0);
  const correct = tp + neg.length - fp;
  return {
    positives: pos.length,
    negatives: neg.length,
    precision: tp + fp ? tp / (tp + fp) : null,
    recall: pos.length ? tp / pos.length : null,
    first_action: [firsts, posRuns],
    accuracy: scored.length ? correct / scored.length : null,
  };
}

const f2 = (x) => (x == null ? "n/a" : x.toFixed(2));

/** The report, as the design's worked example 2 prints it. */
export function formatReport({ control, metrics, runsPerQuery, rewrites = 0, clients = [], onRecord = null }) {
  const lines = [control.message];
  if (!control.ok) return lines.join("\n");
  const m = metrics;
  lines.push(`queries: ${m.positives + m.negatives} (${m.positives} positive, ${m.negatives} near-miss), ${runsPerQuery} runs each, ${rewrites ? `${rewrites} rewrite${rewrites > 1 ? "s" : ""}` : "no rewrites"}`);
  lines.push(`precision ${f2(m.precision)}, recall ${f2(m.recall)}, first action ${f2(m.first_action[1] ? m.first_action[0] / m.first_action[1] : null)} (${m.first_action[0]}/${m.first_action[1]} runs)`);
  if (onRecord) lines.push(onRecord);
  const recall = m.recall ?? 0;
  lines.push(recall < PLATEAU ? `recall below ${PLATEAU}: recommending routing; rewriting only on request` : `recall at or above ${PLATEAU}: no routing needed`);
  if (clients.length) lines.push(`clients: ${clients.map((c) => `${c} ${String(c).toLowerCase() === "claude-code" ? "measured" : "unmeasured"}`).join("; ")}`);
  return lines.join("\n");
}

/** The routing options writing-skills offers below the plateau (SC-30). */
export const ROUTING = [
  "a pointer in AGENTS.md, CLAUDE.md or Kiro steering, outside the skill",
  "a session-start hook, for a discipline skill",
  "user invocation through a client command that calls the skill, kept outside it",
  "model invocation as it stands",
  "a rewrite of the description, on a split and fresh queries",
];

// --- the ledger --------------------------------------------------------------------------

/** The trigger entry: numbers, ids and hashes only (SC-31, SC-32, SC-44, SC-53). */
export function buildEntry({ skillDir, model, scored, metrics, control, neighbours, queriesPath, description, contentHash: content = contentHash(skillDir), rewrites, usage = [], date = new Date().toISOString().slice(0, 10) }) {
  const seconds = usage.filter((u) => typeof u.seconds === "number");
  const tokens = usage.filter((u) => typeof u.tokens === "number");
  return {
    schema: "skill-ledger/v1",
    kind: "trigger",
    date,
    skill: skillName(skillDir),
    model,
    client: "claude-code",
    targets: readScope(skillDir).targets.models,
    runner: CLI,
    content_hash: content,
    cases_hash: casesHash(skillDir),
    queries_hash: existsSync(queriesPath) ? hashOf(readFileSync(queriesPath)) : null,
    neighbour_hash: neighbourHash(neighbours),
    neighbours: neighbours.length,
    description_hash: hashOf(description),
    writing_skills: contentHash(WRITING_SKILLS),
    control: [control.triggers, control.runs],
    queries: Object.fromEntries(scored.map((q) => [q.id, [q.should_trigger ? 1 : 0, q.triggers, q.firsts, q.runs]])),
    precision: metrics.precision,
    recall: metrics.recall,
    first_action: metrics.first_action,
    rewrites,
    plateau: PLATEAU,
    routing: (metrics.recall ?? 0) < PLATEAU,
    runs: usage.length,
    seconds: seconds.length ? Math.round(seconds.reduce((s, u) => s + u.seconds, 0) / seconds.length) : null,
    tokens: tokens.length ? Math.round(tokens.reduce((s, u) => s + u.tokens, 0) / tokens.length) : null,
    cost_usd: Math.round(usage.reduce((s, u) => s + (u.cost_usd ?? 0), 0) * 10000) / 10000,
  };
}

/** Each run's seconds, cost and tokens in a claude plugin eval result; tokens come from the kept trace, null without it. */
export const usageOf = (result, tokensOf = traceTokens) =>
  result.cases.flatMap((c) => (c.arms.with ?? []).map((r) => ({ seconds: r.durationSeconds ?? null, cost_usd: (r.costUsd ?? 0) + (r.judgeCostUsd ?? 0), tokens: r.tracePath ? tokensOf(r.tracePath) : null })));

// --- rewrites, only on request --------------------------------------------------------

/** A stratified 60/40 split of the queries into training and validation, seeded. */
export function split(queries, seed = 42) {
  let a = seed >>> 0;
  const rand = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const shuffle = (xs) => {
    const out = [...xs];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  const train = [];
  const validation = [];
  for (const group of [queries.filter((q) => q.should_trigger), queries.filter((q) => !q.should_trigger)]) {
    const s = shuffle(group);
    const nVal = Math.max(1, Math.round(s.length * 0.4));
    validation.push(...s.slice(0, nVal));
    train.push(...s.slice(nVal));
  }
  return { train, validation };
}

/** The best description by validation accuracy, the earlier on a tie (SC-42). */
export const best = (candidates) => candidates.reduce((b, c) => (c.validation > b.validation ? c : b));

/**
 * The frontmatter lines a SKILL.md's description takes: its `description:`
 * line and, for a block scalar, the indented lines under it. [start, end).
 */
function descriptionLines(lines) {
  const end = lines.findIndex((l, i) => i > 0 && l.trim() === "---");
  const start = lines.findIndex((l, i) => i > 0 && i < end && /^description:/.test(l));
  if (start < 0) throw new Error("SKILL.md has no description line in its frontmatter");
  let stop = start + 1;
  while (stop < end && /^\s+\S|^\s*$/.test(lines[stop])) stop++;
  return [start, stop];
}

/** SKILL.md's text with another description, quoted on one line; nothing else changes. */
export function withDescription(text, description) {
  const lines = text.split("\n");
  const [start, stop] = descriptionLines(lines);
  lines.splice(start, stop - start, `description: ${JSON.stringify(description)}`);
  return lines.join("\n");
}

/** A unified diff of the description, for the user to accept (SC-33). */
export function descriptionDiff(skillMdPath, text, description) {
  const lines = text.split("\n");
  const [start, stop] = descriptionLines(lines);
  const removed = lines.slice(start, stop).map((l) => `-${l}`).join("\n");
  return `--- a/${skillMdPath}\n+++ b/${skillMdPath}\n@@ frontmatter @@\n${removed}\n+description: ${JSON.stringify(description)}\n`;
}

// --- the run ------------------------------------------------------------------------------

/** A temporary plugin whose copy of the skill has another description. */
function pluginWithDescription(skillDir, description, buildArgs) {
  const plugin = buildPlugin(buildArgs);
  const path = join(plugin, "skills", skillName(skillDir), "SKILL.md");
  writeFileSync(path, withDescription(readFileSync(path, "utf8"), description));
  return plugin;
}

/**
 * The trigger eval: control, queries, metrics and, on request, rewrites.
 * `run(pluginDir, runs)` runs claude plugin eval and returns its result
 * (replaced in tests). Returns { control, scored, metrics, rewrites, report, entry }.
 */
export function triggerEval({ skillDir, queriesPath, run: runEval, runs = RUNS, model = null, rewrite = false, improve = null, clients = [] }) {
  const usage = [];
  const run = (pluginDir, n) => {
    const result = runEval(pluginDir, n);
    usage.push(...usageOf(result));
    return result;
  };
  const name = skillName(skillDir);
  const skill = readSkill(skillDir);
  const { control: controlQuery, queries, fresh } = readQueries(queriesPath, name);
  const neighbours = neighboursOf(skillDir);
  const plugin = (cases, description = skill.fields.description) =>
    description === skill.fields.description
      ? buildPlugin({ skillDir, neighbours, cases })
      : pluginWithDescription(skillDir, description, { skillDir, neighbours, cases });
  const casesOf = (qs) => Object.fromEntries(qs.map((q) => [q.id, triggerCase(name, q.query)]));

  const controlResult = run(plugin({ control: triggerCase(name, controlQuery) }), RUNS);
  const controlRuns = runsOfCase(controlResult.cases.find((c) => c.name === "control") ?? { arms: { with: [] } }, name);
  const control = { ...controlOutcome(controlRuns.filter((r) => r.triggered).length, controlRuns.length || RUNS), triggers: controlRuns.filter((r) => r.triggered).length, runs: controlRuns.length };
  if (!control.ok) return { control, report: formatReport({ control }), entry: null };

  const scored = scoreQueries(run(plugin(casesOf(queries)), runs), queries, name);
  let metrics = metricsOf(scored);
  let rewrites = 0;
  let onRecord = null;
  let proposal = null;
  let recorded = { description: skill.fields.description, contentHash: contentHash(skillDir) };
  if (rewrite) {
    const pos = fresh.filter((q) => q.should_trigger).length;
    const neg = fresh.length - pos;
    if (pos < FRESH_POSITIVE || neg < FRESH_NEGATIVE) throw new Error(`a rewrite needs at least ${FRESH_POSITIVE} positive and ${FRESH_NEGATIVE} near-miss fresh queries unused so far (SC-29); evals/triggers.json has ${pos} and ${neg}`);
    const { train, validation } = split(queries);
    const acc = (s, subset) => metricsOf(s.filter((q) => subset.some((x) => x.id === q.id))).accuracy;
    const candidates = [{ description: skill.fields.description, validation: acc(scored, validation), scored }];
    const history = [];
    for (let i = 1; i <= MAX_REWRITES; i++) {
      const prev = candidates.at(-1);
      const trainScored = prev.scored.filter((q) => train.some((x) => x.id === q.id));
      const evalResults = {
        description: prev.description,
        summary: { passed: trainScored.filter((q) => q.triggered === q.should_trigger).length, failed: trainScored.filter((q) => q.triggered !== q.should_trigger).length, total: trainScored.length },
        results: trainScored.map((q) => ({ query: queries.find((x) => x.id === q.id).query, should_trigger: q.should_trigger, triggers: q.triggers, runs: q.runs, pass: q.triggered === q.should_trigger })),
      };
      const { description } = (improve ?? improveDescription)({ skillName: name, skillContent: skill.text, currentDescription: prev.description, evalResults, history, model });
      history.push({ description: prev.description, passed: evalResults.summary.passed, total: evalResults.summary.total, results: evalResults.results });
      const s = scoreQueries(run(plugin(casesOf(queries), description), runs), queries, name);
      candidates.push({ description, validation: acc(s, validation), scored: s });
      rewrites = i;
    }
    const chosen = best(candidates);
    if (chosen !== candidates[0]) {
      const freshScored = scoreQueries(run(plugin(casesOf(fresh), chosen.description), runs), fresh, name);
      metrics = metricsOf(freshScored);
      onRecord = `on record: rewrite ${candidates.indexOf(chosen)}, validation accuracy ${f2(chosen.validation)} against ${f2(candidates[0].validation)}, scored on ${fresh.length} fresh queries`;
      proposal = descriptionDiff(`${name}/SKILL.md`, skill.text, chosen.description);
      // The result on record is the rewritten skill's: the entry matches the skill only once the user accepts the diff.
      recorded = { description: chosen.description, contentHash: hashFiles(skillDir, contentFiles(skillDir), { "SKILL.md": withDescription(skill.text, chosen.description) }) };
      scored.splice(0, scored.length, ...freshScored);
    } else {
      onRecord = "on record: the original description; no rewrite beat it on validation";
    }
  }
  const report = formatReport({ control, metrics, runsPerQuery: runs, rewrites, clients, onRecord });
  const entry = buildEntry({ skillDir, model, scored, metrics, control, neighbours, queriesPath, description: recorded.description, contentHash: recorded.contentHash, rewrites, usage });
  return { control, scored, metrics, rewrites, report, entry, proposal };
}

function main() {
  let opt;
  let positionals;
  try {
    ({ values: opt, positionals } = parseArgs({
      allowPositionals: true,
      options: {
        "max-cost-usd": { type: "string" },
        queries: { type: "string" },
        runs: { type: "string", default: String(RUNS) },
        model: { type: "string" },
        "judge-model": { type: "string" },
        append: { type: "boolean" },
        rewrite: { type: "boolean" },
        "dry-run": { type: "boolean" },
        json: { type: "boolean" },
        help: { type: "boolean", short: "h" },
      },
    }));
  } catch (error) {
    console.error(`trigger-eval: ${error.message}\n${USAGE}`);
    process.exit(2);
  }
  if (opt.help) return console.log(USAGE);
  const [skillDir, ...extra] = positionals;
  const maxCostUsd = Number(opt["max-cost-usd"]);
  // Required flags first, before any plugin is built or claude is called: a refused call creates and spends nothing.
  if (!skillDir || extra.length || !(maxCostUsd > 0)) {
    console.error(`trigger-eval: needs a skill folder and --max-cost-usd <usd>, a number above 0\n${USAGE}`);
    process.exit(2);
  }
  if (!opt.model) {
    console.error(`trigger-eval: needs --model <model>: every ledger entry records the model that ran it (SC-44)\n${USAGE}`);
    process.exit(2);
  }
  const scope = readScope(skillDir);
  if (scope.invocation === "user") {
    console.error("trigger-eval: the user invokes this skill (evals/scope.json): it has no trigger eval; route it through a command or pointer outside the skill");
    process.exit(1);
  }
  const queriesPath = opt.queries ?? join(skillDir, "evals", "triggers.json");
  if (opt["dry-run"]) {
    const name = skillName(skillDir);
    const { control, queries } = readQueries(queriesPath, name);
    const neighbours = neighboursOf(skillDir);
    const plugin = buildPlugin({ skillDir, neighbours, cases: { control: triggerCase(name, control) } });
    console.log(`plugin with ${name} and ${neighbours.length} neighbours: ${plugin}`);
    console.log(`control: ${control}\nqueries: ${queries.length}; ${RUNS} control runs and ${queries.length * Number(opt.runs)} query runs`);
    return;
  }
  if (detectRunner() !== CLI) {
    console.error("trigger-eval: claude plugin eval is not available here; trigger evals need Claude Code's CLI, so triggering stays unmeasured in this client");
    process.exit(1);
  }
  let total = 0;
  // Results, kept traces and the reports go to the skill's workspace, one folder per claude plugin eval call.
  const iteration = nextIteration(skillDir);
  let calls = 0;
  const run = (pluginDir, runs) => {
    // --max-cost-usd is the eval's whole budget: each call gets what is left of it.
    const left = Math.round((maxCostUsd - total) * 100) / 100;
    if (left <= 0) throw new Error(`the budget of $${maxCostUsd} is spent; no scores`);
    calls += 1;
    const outputDir = join(iteration, calls === 1 ? "control" : `queries-${calls - 1}`);
    const { result } = runPluginEval({ pluginDir, runs, ablation: "none", model: opt.model, judgeModel: opt["judge-model"], maxCostUsd: left, keepTemp: true, outputDir });
    total += result.costUsd ?? 0;
    if (result.partial) throw new Error(`claude plugin eval stopped early (${result.partialReason}); no scores`);
    return result;
  };
  let out;
  try {
    out = triggerEval({ skillDir, queriesPath, run, runs: Number(opt.runs), model: opt.model ?? null, rewrite: opt.rewrite, clients: scope.targets.clients });
  } catch (error) {
    console.error(`trigger-eval: ${error.message}`);
    process.exit(1);
  }
  if (opt.json) console.log(JSON.stringify({ format: "skill-trigger/v1", ...out, cost_usd: total }, null, 1));
  else {
    console.log(out.report);
    if (out.entry?.routing) console.log(`routing options, for you to pick:\n${ROUTING.map((r) => `  - ${r}`).join("\n")}`);
    if (out.proposal) console.log(`proposed change, applied only if you accept it:\n${out.proposal}`);
    console.log(`cost: $${total.toFixed(2)} at list price`);
  }
  if (opt.append && out.entry) {
    const ledger = join(skillDir, "evals", "ledger.jsonl");
    mkdirSync(join(skillDir, "evals"), { recursive: true });
    appendFileSync(ledger, `${JSON.stringify({ ...out.entry, cost_usd: Math.round(total * 10000) / 10000 })}\n`);
    if (!opt.json) console.log(`appended to ${ledger}`);
  }
  process.exit(out.control.ok ? 0 : 1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
