#!/usr/bin/env node
// The verdict step: turns graded runs into per-case verdicts from integer pass
// counts and keeps them in the skill's evals/ledger.jsonl. Replaces
// skill-creator's scripts/aggregate_benchmark.py (Apache 2.0, changed:
// rewritten in Node; pooled means and standard deviations give way to the
// per-case sign rule of the writing-skills design, "Prove it").
//
//   node aggregate-benchmark.mjs <skill-dir> --runs <runs> [--baseline-runs <file>]
//     [--tier proof|release|held-out] [--model <m>] [--client <c>] [--append] [--json]
//   node aggregate-benchmark.mjs <skill-dir> --freeze <iteration-dir> [--model <m>]
//   node aggregate-benchmark.mjs <skill-dir> --stability <runs> [--append] [--json]
//   node aggregate-benchmark.mjs <skill-dir> --rerun --model <m> --max-cost-usd <usd> [--tier proof|release] [--dry-run]
//   node aggregate-benchmark.mjs <skill-dir> --rescore <percent> [--json]
//   node aggregate-benchmark.mjs --draw-calibration <runs> --out <sheet.json> [--seed <n>]
//   node aggregate-benchmark.mjs --calibrate <sheet.json> [--key <file>] [--ledger <file>] [--append]
//
// <runs> is a skill-runs/v1 file (runner.mjs), a claude plugin eval result,
// or a skill-creator workspace iteration folder. The verdict rule is one pure
// function, verdictOf(), of per-case counts and T's percentage; the report,
// the stability check and re-scoring all call it. Exits 1 when the runs can't
// be a proof as asked (changed since the freeze, gap runs, the wrong
// baseline), 2 on a usage error. Never prompts.
//
// Needs Node 22 or newer and nothing else. The functions are exported for
// aggregate-benchmark.test.mjs (node --test).

import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { buildPlugin, casesFolder, casesNeedScaffold, CLI, detectRunner, freeze, fromPluginEval, graderHashOf, nextIteration, readRuns, runPluginEval, skillName, WRITING_SKILLS } from "./runner.mjs";
import { casesHash, contentHash, hashOf, heldOutHash, readLedger, readScope } from "./skill.mjs";

export const USAGE = `usage: aggregate-benchmark.mjs <skill-dir> --runs <runs> [options]
       aggregate-benchmark.mjs <skill-dir> --freeze <iteration-dir> [--model <m>]
       aggregate-benchmark.mjs <skill-dir> --stability <runs> [--append]
       aggregate-benchmark.mjs <skill-dir> --rerun --model <m> --max-cost-usd <usd> [--tier proof|release] [--dry-run]
       aggregate-benchmark.mjs <skill-dir> --rescore <percent>
       aggregate-benchmark.mjs --draw-calibration <runs> --out <sheet.json> [--seed <n>]
       aggregate-benchmark.mjs --calibrate <sheet.json> [--key <file>] [--ledger <file>] [--append]

Decides each case from integer pass counts (W, B, a, r) by the rule
T = max(2, ceil(20% of a x r)), the verdict from the cases, and the flags
(saturated, slipped, non-discriminating, noisy). <runs> is a skill-runs/v1
file, a claude plugin eval result, or a workspace iteration folder.

  --baseline-runs <file>   a second result: the previous version's runs
  --replaces <dir>         the skill this one replaces, whose runs are the baseline
  --judge-model <m>        the judge model of claude plugin eval's llm graders: --rerun
                           passes it on and freezes it into the iteration; with --freeze,
                           --runs or --draw-calibration, the one that judged results run
                           by hand (an iteration's frozen.json supplies it otherwise)
  --tier <t>               proof (default), release (a target model) or held-out
  --model, --client <x>    what ran the runs (default: from the runs; claude-code);
                           --model is required with --rerun
  --max-cost-usd <usd>     the budget of a --rerun at list price, above 0 (required with --rerun)
  --append                 append the entry to evals/ledger.jsonl
  --freeze <dir>           record the hashes before subagent runs (SC-21)
  --stability <runs>       resample 9 runs per configuration into 3- and 5-run proofs
  --rerun                  run the proof again through claude plugin eval and append it
                           (with --tier release, on a target model); needs --model and
                           --max-cost-usd, both checked before anything runs
  --rescore <percent>      re-score the ledger's proofs with T at <percent>
  --draw-calibration <r>   draw 30 graded assertion results to judge blind into
                           --out <sheet.json>, the answers into <sheet>.key.json
  --calibrate <sheet>      record the filled sheet in writing-skills' own ledger,
                           with the grader hash of its draw (--key: the key file)
  --json                   print JSON instead of the report
  --help                   show this help`;

export const LEDGER_FORMAT = "skill-ledger/v1";
export const PERCENT = 20;
export const MIN_T = 2;
export const PROOF_CASES = 5;
export const PROOF_RUNS = 3;
export const CALIBRATION_SIZE = 30;
export const CALIBRATION_PASS = 27;
export const OWN_LEDGER = join(WRITING_SKILLS, "evals", "ledger.jsonl");

// --- the rule: pure functions of integers --------------------------------------

/** T = max(2, ⌈percent% × a × r⌉), in integers: no floating-point boundary. */
export const thresholdOf = (a, r, percent = PERCENT) => Math.max(MIN_T, Math.floor((a * r * percent + 99) / 100));

const sum = (xs) => xs.reduce((s, x) => s + x, 0);

/**
 * One case's result and flags from its counts: { a, r, W, B, with, baseline,
 * assertions }, where `with` and `baseline` are passes per run and
 * `assertions` maps an assertion to [passes with, passes without] over r runs.
 */
export function caseOf(c, percent = PERCENT) {
  const { a, r, W, B } = c;
  const T = thresholdOf(a, r, percent);
  const d = W - B;
  const result = d >= T ? "win" : -d >= T ? "loss" : "tie";
  const total = a * r;
  const saturated = total > 0 && W * 100 >= 95 * total && B * 100 >= 95 * total;
  const slipped = result === "tie" && W < B;
  const constant = Object.entries(c.assertions ?? {})
    .filter(([, [w, b]]) => w === r && b === r)
    .map(([id]) => id);
  const spread = (xs) => (xs?.length ? Math.max(...xs) - Math.min(...xs) : 0);
  const noisy = spread(c.with) * 2 > a || spread(c.baseline) * 2 > a;
  return { T, delta: d, result, saturated, slipped, constant, noisy };
}

/**
 * The verdict of a set of cases: regression if any is a loss; uplift shown if
 * at least half (rounded up) are wins and none a loss; no uplift if all tie;
 * inconclusive otherwise. `cases` maps a name to its counts.
 */
export function verdictOf(cases, percent = PERCENT) {
  const results = Object.fromEntries(Object.entries(cases).map(([name, c]) => [name, caseOf(c, percent)]));
  const rs = Object.values(results);
  const wins = rs.filter((x) => x.result === "win").length;
  const losses = rs.filter((x) => x.result === "loss").length;
  const ties = rs.length - wins - losses;
  const verdict = losses > 0 ? "regression" : wins >= Math.ceil(rs.length / 2) && wins > 0 ? "uplift shown" : ties === rs.length ? "no uplift" : "inconclusive";
  return { verdict, wins, ties, losses, n: rs.length, results };
}

// --- from runs to counts ------------------------------------------------------------

/**
 * Per-case counts from skill-runs/v1. The assertions are the union of the
 * graders seen in the case's runs; a run that lacks one fails it.
 */
export function countsOf(runsDoc) {
  const out = {};
  for (const c of runsDoc.cases) {
    const ids = [...new Set([...c.runs.with, ...c.runs.baseline].flatMap((r) => Object.keys(r.passes)))].sort();
    const passed = (run) => ids.filter((id) => run.passes[id] === true).length;
    const r = Math.min(c.runs.with.length, c.runs.baseline.length);
    const withRuns = c.runs.with.slice(0, r);
    const baseRuns = c.runs.baseline.slice(0, r);
    const w = withRuns.map(passed);
    const b = baseRuns.map(passed);
    out[c.name] = {
      a: ids.length,
      r,
      W: sum(w),
      B: sum(b),
      with: w,
      baseline: b,
      assertions: Object.fromEntries(ids.map((id) => [id, [withRuns.filter((x) => x.passes[id] === true).length, baseRuns.filter((x) => x.passes[id] === true).length]])),
    };
  }
  return out;
}

const mean = (xs) => {
  const v = xs.filter((x) => typeof x === "number");
  return v.length ? sum(v) / v.length : null;
};

/** Mean tokens, seconds and cost per run, with the skill and on the baseline. */
export function costOf(runsDoc) {
  const runs = (side) => runsDoc.cases.flatMap((c) => c.runs[side]);
  const of = (key, round) => ({ with: round(mean(runs("with").map((r) => r[key]))), baseline: round(mean(runs("baseline").map((r) => r[key]))) });
  const r = (x) => (x == null ? null : Math.round(x));
  const usd = (x) => (x == null ? null : Math.round(x * 10000) / 10000);
  return { tokens: of("tokens", r), seconds: of("seconds", r), cost_usd: of("cost_usd", usd) };
}

// --- the ledger ---------------------------------------------------------------------

/** Proof attempts so far on these cases and this model, plus one (SC-55). */
export const attemptOf = (entries, cases_hash, model) => entries.filter((e) => e.kind === "proof" && e.cases_hash === cases_hash && e.model === model).length + 1;

/** True when `grader` has a passing blind calibration in the given ledger entries (SC-49). */
export const calibrated = (grader, ownEntries) =>
  ownEntries.some((e) => e.kind === "calibration" && e.grader === grader && e.agreements >= CALIBRATION_PASS && e.judgements >= CALIBRATION_SIZE);

/**
 * The labels a report shows for an entry: "uncalibrated" when no passing
 * calibration matches its grader (the judge, on the CLI path), "calibrated on
 * <version>" when the matching calibrations ran on other Claude Code versions
 * than the proof did, and the labels it records.
 */
export function labelsOf(entry, ownEntries) {
  const out = [];
  if (entry.verdict === "uplift shown") {
    const matching = ownEntries.filter((e) => e.kind === "calibration" && e.grader === entry.grader && e.agreements >= CALIBRATION_PASS && e.judgements >= CALIBRATION_SIZE);
    if (!matching.length) out.push("uncalibrated");
    else if (entry.claude_version && !matching.some((e) => e.claude_version === entry.claude_version)) {
      const latest = matching.filter((e) => e.claude_version).at(-1);
      if (latest) out.push(`calibrated on ${latest.claude_version}`);
    }
  }
  for (const l of entry.labels ?? []) if (!out.includes(l)) out.push(l);
  return out;
}

/** Why these runs can't be recorded as asked, or null (SC-17, SC-18, SC-20, SC-21). */
export function refusal({ runsDoc, hashes, tier, entries, baseline, replaces = false }) {
  if (runsDoc.purpose === "gap") return "these are gap runs: the proof never reuses them (SC-21); run the proof afresh";
  // A run that never started, or ran without its judge graders, has no counts to compare: no verdict, as in trigger-eval.mjs.
  if (runsDoc.partial) return `claude plugin eval stopped early (${runsDoc.partial_reason ?? "no reason given"}); partial results are no proof: rerun with a higher --max-cost-usd`;
  if (runsDoc.cases.some((c) => [...c.runs.with, ...c.runs.baseline].some((r) => r.skipped_paid_graders))) return "some runs' judge graders were skipped by the cost ceiling, so their scores aren't comparable; partial results are no proof: rerun with a higher --max-cost-usd";
  const frozen = runsDoc.frozen;
  if (!frozen) return "the runs carry no frozen hashes: freeze before running (--freeze, or run through runner.mjs) so the proof follows the last edit (SC-21)";
  if (frozen.content_hash !== hashes.content || frozen.cases_hash !== hashes.cases) return "the skill or its cases changed after these runs were frozen: rerun the proof (SC-21)";
  const late = runsDoc.cases.flatMap((c) => [...c.runs.with, ...c.runs.baseline]).some((r) => r.graded_at && frozen.frozen_at && r.graded_at < frozen.frozen_at);
  if (late) return "some runs were graded before the freeze: every proof run follows the freezing of the assertions and the last edit (SC-21)";
  const early = runsDoc.cases.flatMap((c) => [...c.runs.with, ...c.runs.baseline]).some((r) => r.started_at && frozen.frozen_at && r.started_at < frozen.frozen_at);
  if (early) return "some runs started before the freeze: every proof run follows the freezing of the assertions and the last edit (SC-21)";
  if (tier === "held-out") return null;
  const earlier = entries.some((e) => e.kind === "proof" && e.content_hash !== hashes.content);
  // The current content is a changed skill until its first proof, which compares it with the previous version;
  // after that, a rerun of the same content (on a new model, say) compares against no skill.
  const provedNow = entries.some((e) => e.kind === "proof" && e.content_hash === hashes.content);
  if (earlier && !provedNow && baseline === "none") return "this skill has a proof on earlier content but none on this content: compare against the previous version (--baseline-runs), not no skill (SC-18)";
  // A skill that replaces another (--replaces) is a changed one: its previous version is the skill it replaces.
  if (!earlier && baseline === "previous" && !replaces) return "a new skill is compared against no skill (SC-18); for a skill that replaces another, name it with --replaces";
  return null;
}

/** The tier the counts allow: smoke below 5 cases or 3 runs per configuration (SC-17, SC-20). */
export function tierOf(counts, asked) {
  const cases = Object.values(counts);
  const minRuns = Math.min(...cases.map((c) => c.r));
  if (asked === "held-out") return cases.length >= 2 && minRuns >= PROOF_RUNS ? "held-out" : "smoke";
  return cases.length >= PROOF_CASES && minRuns >= PROOF_RUNS ? asked : "smoke";
}

/**
 * The ledger entry for a proof, release or held-out run (SC-31, SC-44,
 * SC-51, SC-52, SC-55, SC-56). Numbers, ids and hashes only (SC-32).
 */
export function buildEntry({ runsDoc, skillDir, tier, model, client, scope, entries, hashes, baseline, date = new Date().toISOString().slice(0, 10) }) {
  const counts = countsOf(runsDoc);
  const v = verdictOf(counts);
  const cost = costOf(runsDoc);
  const entry = {
    schema: LEDGER_FORMAT,
    kind: tier === "held-out" ? "held-out" : "proof",
    ...(tier === "held-out" ? {} : { tier }),
    date,
    skill: skillName(skillDir),
    model,
    client,
    targets: scope.targets.models,
    runner: runsDoc.runner,
    ...(runsDoc.claude_version ? { claude_version: runsDoc.claude_version } : {}),
    ...(runsDoc.runner === CLI && runsDoc.judge_model ? { judge_model: runsDoc.judge_model } : {}),
    content_hash: hashes.content,
    cases_hash: hashes.cases,
    grader: graderHashOf(runsDoc),
    writing_skills: contentHash(WRITING_SKILLS),
    baseline,
    ...(baseline === "previous" && runsDoc.baseline_content_hash ? { baseline_content_hash: runsDoc.baseline_content_hash } : {}),
    ...(tier === "held-out" ? {} : { attempt: attemptOf(entries, hashes.cases, model) }),
    percent: PERCENT,
    verdict: v.verdict,
    labels: tier === "held-out" ? [] : ["development cases only"],
    cases: counts,
    tokens: cost.tokens,
    seconds: cost.seconds,
    cost_usd: cost.cost_usd,
  };
  return entry;
}

/** The verdict of a recorded entry, recomputed from its counts, with T at `percent`. */
export const rescore = (entry, percent = entry.percent ?? PERCENT) => verdictOf(entry.cases, percent);

// --- the report ---------------------------------------------------------------------

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const thousands = (n) => n.toLocaleString("en-US");
const round100 = (n) => Math.round(n / 100) * 100;

/** A case's flags as the report words them. */
export function flagText(c, x) {
  const parts = [];
  const constant = x.constant.length ? `${plural(x.constant.length, "assertion passes", "assertions pass")} in every run of both` : null;
  if (x.saturated) parts.push(constant ? `saturated; ${constant}` : "saturated");
  else if (constant) parts.push(constant);
  if (x.slipped) parts.push(`slipped: ${c.W} passes with the skill, ${c.B} without`);
  if (x.noisy) parts.push(`noisy: runs range ${Math.min(...c.with)}–${Math.max(...c.with)} with the skill, ${Math.min(...c.baseline)}–${Math.max(...c.baseline)} without`);
  return parts.join("; ");
}

const costLine = (e) => {
  const side = (key) => {
    const t = e.tokens?.[key];
    const s = e.seconds?.[key];
    const what = t != null ? `${thousands(round100(t))} tokens` : e.cost_usd?.[key] != null ? `$${e.cost_usd[key].toFixed(2)}` : "unknown cost";
    return `${what} and ${s ?? "?"} s`;
  };
  return `cost: with the skill ${side("with")} per run; baseline ${side("baseline")}`;
};

/**
 * The report of a ledger entry, as the design's worked examples print it.
 * `ownEntries` are writing-skills' own ledger entries (calibrations);
 * `entries` the skill's, for proofs on other models.
 */
export function formatReport(entry, { ownEntries = [], entries = [] } = {}) {
  const v = verdictOf(entry.cases, entry.percent ?? PERCENT);
  const head = [entry.skill, entry.kind === "held-out" ? "held-out" : entry.tier, entry.model, `baseline: ${entry.baseline === "previous" ? "previous version" : "none"}`];
  if (entry.attempt) head.push(`attempt ${entry.attempt}`);
  const lines = [head.join(" · ")];
  if (entry.tier === "smoke") {
    lines.push(`smoke: ${plural(v.wins, "win", "wins")}, ${plural(v.ties, "tie", "ties")}, ${plural(v.losses, "loss", "losses")} of ${plural(v.n, "case", "cases")}; never uplift (SC-20)`);
  } else {
    lines.push(`verdict: ${v.verdict} (${plural(v.wins, "win", "wins")}, ${plural(v.ties, "tie", "ties")}, ${plural(v.losses, "loss", "losses")} of ${plural(v.n, "case", "cases")})`);
    const labels = labelsOf({ ...entry, verdict: v.verdict }, ownEntries);
    if (labels.length) lines.push(`labels: ${labels.join(", ")}`);
  }
  const flagged = Object.entries(v.results)
    .map(([name, x]) => [name, x, flagText(entry.cases[name], x)])
    .filter(([, , t]) => t);
  const width = Math.max(0, ...flagged.map(([n]) => n.length)) + 3;
  for (const [name, x, t] of flagged) lines.push(`  ${name.padEnd(width)}${x.result.padEnd(5)}${t}`);
  lines.push(costLine(entry));
  const others = new Map();
  for (const e of entries) {
    if (e.kind === "proof" && e.model !== entry.model && e.content_hash === entry.content_hash && e.cases_hash === entry.cases_hash) others.set(e.model, e);
  }
  for (const [model, e] of others) lines.push(`previous on ${model}: ${e.verdict} (${e.date})`);
  return lines.join("\n");
}

// --- stability (SC-50) ----------------------------------------------------------------

/** Every k-element subset of [0, n), in order. */
export function combinations(n, k) {
  const out = [];
  const pick = (start, acc) => {
    if (acc.length === k) return out.push([...acc]);
    for (let i = start; i < n; i++) pick(i + 1, [...acc, i]);
  };
  pick(0, []);
  return out;
}

/** The counts of the cases on a choice of run indices, with the skill and on the baseline. */
export function subsample(counts, withIdx, baseIdx) {
  return Object.fromEntries(
    Object.entries(counts).map(([name, c]) => {
      const w = withIdx.map((i) => c.with[i]);
      const b = baseIdx.map((i) => c.baseline[i]);
      return [name, { a: c.a, r: withIdx.length, W: sum(w), B: sum(b), with: w, baseline: b, assertions: {} }];
    }),
  );
}

/**
 * The stability of a verdict from 9 runs per configuration: for every choice
 * of k of the runs (k = 3 and 5) on each side, the verdict; the share that
 * differs from the most common one. Over 10% at 3 runs, proofs use 5 runs;
 * over 10% at 5 runs too, T widens to 25%.
 */
export function stabilityOf(counts, percent = PERCENT) {
  const n = Math.min(...Object.values(counts).map((c) => c.r));
  const at = (k) => {
    const tally = {};
    const combos = combinations(n, k);
    for (const wi of combos) {
      for (const bi of combos) {
        const v = verdictOf(subsample(counts, wi, bi), percent).verdict;
        tally[v] = (tally[v] ?? 0) + 1;
      }
    }
    const total = combos.length ** 2;
    const [modal, count] = Object.entries(tally).sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1))[0];
    return { k, samples: total, modal, differing: total - count, share: Math.round(((total - count) / total) * 10000) / 10000, tally };
  };
  const three = at(3);
  const five = at(5);
  const recommendation = three.differing * 10 <= three.samples ? "proofs keep 3 runs" : five.differing * 10 <= five.samples ? "proofs use 5 runs" : "proofs use 5 runs and T at 25%";
  return { runs: n, three, five, recommendation };
}

// --- calibration (SC-49, SC-58, SC-59) -------------------------------------------------

/** A small seeded generator (mulberry32), so a draw can be repeated. */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 30 graded assertion results drawn at random for a blind judgement. The
 * sheet names the case, side, run and assertion, and the runner, judge model,
 * Claude Code version and grader hash that graded them, without the grader's
 * answers; the key holds the answers, for its own file. A draw id ties the two.
 */
export function drawCalibration(runsDoc, { n = CALIBRATION_SIZE, seed = 1 } = {}) {
  const pool = [];
  for (const c of runsDoc.cases) {
    for (const side of ["with", "baseline"]) {
      c.runs[side].forEach((run, i) => {
        for (const [assertion, passed] of Object.entries(run.passes)) pool.push({ case: c.name, side, run: i + 1, assertion, passed });
      });
    }
  }
  const rand = seeded(seed);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const drawn = pool.slice(0, n);
  const grader = graderHashOf(runsDoc);
  const draw = hashOf(JSON.stringify([grader, seed, drawn])).slice(7, 19);
  return {
    sheet: {
      format: "skill-calibration-sheet/v1",
      draw,
      runner: runsDoc.runner,
      judge_model: runsDoc.judge_model ?? null,
      claude_version: runsDoc.claude_version ?? null,
      grader,
      items: drawn.map(({ passed: _, ...rest }, i) => ({ id: i + 1, ...rest, person: null, cares: null })),
    },
    key: { format: "skill-calibration-key/v1", draw, grader, answers: drawn.map((d, i) => ({ id: i + 1, grader: d.passed })) },
  };
}

/** The judgements from a filled sheet and its key: [{ id, case, assertion, grader, person, cares }]. */
export function judgementsOf(sheet, key) {
  if (sheet.draw !== key.draw || sheet.grader !== key.grader) throw new Error("the key belongs to another draw: use the key written with this sheet");
  const answers = new Map(key.answers.map((a) => [a.id, a.grader]));
  return sheet.items.map((i) => ({ ...i, grader: answers.get(i.id) }));
}

/**
 * The calibration entry from a person's judgements: [{ id, case, assertion,
 * grader, person, cares }]. Agreements count person === grader; 27 of 30 pass.
 * Each assertion the person would not care about is proposed for deletion.
 */
export function calibrationEntry(judgements, { grader, claudeVersion = null, date = new Date().toISOString().slice(0, 10) }) {
  const agreements = judgements.filter((j) => j.person === j.grader).length;
  const notCared = [...new Set(judgements.filter((j) => j.cares === false).map((j) => `${j.case}/${j.assertion}`))].sort();
  return {
    schema: LEDGER_FORMAT,
    kind: "calibration",
    date,
    grader,
    ...(claudeVersion ? { claude_version: claudeVersion } : {}),
    writing_skills: contentHash(WRITING_SKILLS),
    judgements: judgements.length,
    agreements,
    passed: judgements.length >= CALIBRATION_SIZE && agreements >= CALIBRATION_PASS,
    not_cared: notCared,
  };
}

/** The calibration's report: agreements, and the assertions proposed for deletion. */
export function formatCalibration(e) {
  const lines = [`calibration · ${e.date} · ${e.agreements} of ${e.judgements} agreements: ${e.passed ? "passed" : `failed (${CALIBRATION_PASS} needed); move those assertions into scripts or tighten the grader prompt, then repeat`}`];
  if (e.not_cared.length) lines.push(`would not care if these failed, proposed for deletion: ${e.not_cared.join(", ")}`);
  return lines.join("\n");
}

// --- the command ----------------------------------------------------------------------

/** The hashes a proof of `tier` is keyed on. */
export const hashesOf = (skillDir, tier) => ({ content: contentHash(skillDir), cases: tier === "held-out" ? heldOutHash(skillDir) : casesHash(skillDir) });

/** Where a calibration sheet's key lives: beside it, as <sheet>.key.json. */
export const keyPathOf = (sheetPath) => sheetPath.replace(/(\.json)?$/, ".key.json");

/**
 * Writes <iteration>/frozen.json: the hashes a proof is frozen at, and the
 * model and judge model it is pinned to, which readRuns() takes from there.
 */
export function writeFrozen(iterationDir, skillDir, { model = null, judgeModel = null } = {}) {
  const frozen = { ...freeze(skillDir), ...(model ? { model } : {}), ...(judgeModel ? { judge_model: judgeModel } : {}) };
  mkdirSync(iterationDir, { recursive: true });
  writeFileSync(join(iterationDir, "frozen.json"), `${JSON.stringify(frozen, null, 1)}\n`);
  return frozen;
}

/** Appends one entry to a ledger file (SC-31). */
export function appendEntry(path, entry) {
  mkdirSync(join(path, ".."), { recursive: true });
  appendFileSync(path, `${JSON.stringify(entry)}\n`);
}

const die = (msg, code = 1) => {
  console.error(`aggregate-benchmark: ${msg}`);
  process.exit(code);
};

/** readRuns(), with its refusal printed as the command's error. */
function runsFrom(path, opts) {
  try {
    return readRuns(path, opts);
  } catch (error) {
    return die(error.message);
  }
}

/** The one rerun command any CI can run, as argv after node (SC-45). */
export const rerunCommand = (skillDir, { model, judgeModel = null, maxCostUsd, tier = null }) => [
  join(WRITING_SKILLS, "scripts", "aggregate-benchmark.mjs"),
  skillDir,
  "--rerun",
  ...(tier && tier !== "proof" ? ["--tier", tier] : []),
  "--model",
  model,
  ...(judgeModel ? ["--judge-model", judgeModel] : []),
  "--max-cost-usd",
  String(maxCostUsd),
];

/** The full --rerun command, for a refusal. */
export const RERUN_USAGE = "node aggregate-benchmark.mjs <skill-dir> --rerun --model <model> --max-cost-usd <usd> [--tier proof|release] [--judge-model <judge>] [--dry-run]";

/**
 * Why a --rerun can't start, or null: it needs --model (the proof records the
 * model that ran it, SC-44) and --max-cost-usd above 0 (every claude plugin
 * eval call names its budget). Checked before anything runs or is created.
 */
export function rerunRefusal(opt) {
  if (!opt.model) return `--rerun needs --model <model>: a proof records the model that ran it\nusage: ${RERUN_USAGE}`;
  const usd = Number(opt["max-cost-usd"]);
  if (opt["max-cost-usd"] === undefined || !Number.isFinite(usd) || usd <= 0) {
    return `--rerun needs --max-cost-usd <usd>, a number above 0${opt["max-cost-usd"] === undefined ? "" : ` (not ${opt["max-cost-usd"]})`}: every claude plugin eval call names its budget\nusage: ${RERUN_USAGE}`;
  }
  return null;
}

function rerun(skillDir, opt) {
  // Required flags first: a refused call runs nothing, spends nothing and creates no iteration folder.
  const why = rerunRefusal(opt);
  if (why) die(why, 2);
  const maxCostUsd = Number(opt["max-cost-usd"]);
  const tier = opt.tier ?? "proof";
  checkTier(skillDir, tier, opt.model);
  const plugin = () => buildPlugin({ skillDir, cases: casesFolder(skillDir) });
  if (opt["dry-run"]) {
    const tools = readScope(skillDir).tools;
    console.log(`would run: claude ${["plugin", "eval", "<temporary plugin with the skill and its cases>", "--runs", "3", "--max-cost-usd", String(maxCostUsd), "--model", opt.model, ...(opt["judge-model"] ? ["--judge-model", opt["judge-model"]] : []), ...(tools.length ? ["--allow-tools", ...tools] : []), ...(casesNeedScaffold(skillDir) ? ["--scaffold"] : [])].join(" ")}`);
    console.log(`then append the ${tier} proof on ${opt.model} to ${join(skillDir, "evals", "ledger.jsonl")}`);
    console.log(`one command for CI: node ${rerunCommand(skillDir, { model: opt.model, judgeModel: opt["judge-model"], maxCostUsd, tier }).join(" ")}`);
    return;
  }
  if (detectRunner() !== CLI) die("claude plugin eval is not available here: run the proof with subagents (references/proving.md)");
  const outputDir = nextIteration(skillDir);
  const frozen = writeFrozen(outputDir, skillDir, { model: opt.model, judgeModel: opt["judge-model"] });
  const { result } = runPluginEval({ pluginDir: plugin(), runs: PROOF_RUNS, model: opt.model, judgeModel: opt["judge-model"], maxCostUsd, keepTemp: true, outputDir, allowTools: readScope(skillDir).tools });
  console.log(`results, traces and the report: ${outputDir}; view the outputs with eval-viewer/generate-review.mjs ${outputDir}`);
  const runsDoc = { ...fromPluginEval(result, { judgeModel: opt["judge-model"] ?? null }), frozen, purpose: "proof" };
  record(skillDir, runsDoc, { ...opt, append: true });
}

/** Dies unless the tier fits the skill: a release needs a target model, and only the user names targets (SC-47). */
function checkTier(skillDir, tier, model) {
  if (!["proof", "release", "held-out"].includes(tier)) die(`--tier is proof, release or held-out, not ${tier}`, 2);
  if (tier !== "release") return;
  const scope = readScope(skillDir);
  if (!scope.targets.models.length) die("a skill with no target models has no release tier: its proofs are its evidence (SC-47)");
  if (!model) die("a release names its target model with --model");
  if (!scope.targets.models.includes(model)) die(`${model} is not a target model in evals/scope.json; the user names targets (SC-47)`);
}

function record(skillDir, runsDoc, opt) {
  const scope = readScope(skillDir);
  const { entries } = readLedger(skillDir);
  const own = readLedger(WRITING_SKILLS).entries;
  const asked = opt.tier ?? "proof";
  const model = opt.model ?? runsDoc.model;
  checkTier(skillDir, asked, model);
  if (!model) die("name the model that ran the runs with --model");
  const hashes = hashesOf(skillDir, asked);
  const baseline = opt["baseline-runs"] || runsDoc.baseline_kind === "previous" ? "previous" : "none";
  const why = refusal({ runsDoc, hashes, tier: asked, entries, baseline, replaces: Boolean(opt.replaces) });
  if (why) die(why);
  const counts = countsOf(runsDoc);
  const tier = tierOf(counts, asked);
  const entry = buildEntry({ runsDoc, skillDir, tier, model, client: opt.client ?? "claude-code", scope, entries, hashes, baseline });
  if (opt.replaces) {
    entry.replaces = skillName(opt.replaces);
    entry.baseline_content_hash = contentHash(opt.replaces);
  }
  if (tier === "smoke") {
    entry.tier = "smoke";
    delete entry.attempt;
  }
  const report = formatReport(entry, { ownEntries: own, entries });
  if (opt.json) console.log(JSON.stringify({ format: "skill-verdict/v1", entry, report }, null, 1));
  else console.log(report);
  if (opt.append && tier !== "smoke") {
    appendEntry(join(skillDir, "evals", "ledger.jsonl"), entry);
    if (!opt.json) console.log(`appended to ${join(skillDir, "evals", "ledger.jsonl")}`);
  } else if (opt.append) console.log("smoke results are not ledger entries; run 5 cases x 3 runs for a proof");
}

function main() {
  let opt;
  let positionals;
  try {
    ({ values: opt, positionals } = parseArgs({
      allowPositionals: true,
      options: {
        runs: { type: "string" },
        "baseline-runs": { type: "string" },
        replaces: { type: "string" },
        "judge-model": { type: "string" },
        tier: { type: "string" },
        model: { type: "string" },
        client: { type: "string" },
        append: { type: "boolean" },
        freeze: { type: "string" },
        stability: { type: "string" },
        rerun: { type: "boolean" },
        "max-cost-usd": { type: "string" },
        "dry-run": { type: "boolean" },
        rescore: { type: "string" },
        "draw-calibration": { type: "string" },
        seed: { type: "string" },
        calibrate: { type: "string" },
        key: { type: "string" },
        out: { type: "string" },
        ledger: { type: "string" },
        json: { type: "boolean" },
        help: { type: "boolean", short: "h" },
      },
    }));
  } catch (error) {
    die(`${error.message}\n${USAGE}`, 2);
  }
  if (opt.help) return console.log(USAGE);
  const [skillDir] = positionals;

  if (opt["draw-calibration"]) {
    if (!opt.out) die("--draw-calibration needs --out <sheet.json>; the key goes beside it, in <sheet>.key.json", 2);
    const read = runsFrom(opt["draw-calibration"]);
    // The judge comes from the iteration's frozen.json; --judge-model names it for results run by hand.
    const { sheet, key } = drawCalibration(opt["judge-model"] ? { ...read, judge_model: opt["judge-model"] } : read, { seed: Number(opt.seed ?? 1) });
    const keyPath = keyPathOf(opt.out);
    writeFileSync(opt.out, `${JSON.stringify(sheet, null, 1)}\n`);
    writeFileSync(keyPath, `${JSON.stringify(key, null, 1)}\n`);
    return console.log(`wrote the sheet to ${opt.out} for the user, and the grader's answers to ${keyPath}: keep that file away from them`);
  }
  if (opt.calibrate) {
    const sheet = JSON.parse(readFileSync(opt.calibrate, "utf8"));
    const key = JSON.parse(readFileSync(opt.key ?? keyPathOf(opt.calibrate), "utf8"));
    let judgements;
    try {
      judgements = judgementsOf(sheet, key);
    } catch (error) {
      die(error.message);
    }
    const entry = calibrationEntry(judgements, { grader: sheet.grader, claudeVersion: sheet.claude_version });
    console.log(opt.json ? JSON.stringify(entry, null, 1) : formatCalibration(entry));
    if (opt.append) appendEntry(opt.ledger ?? OWN_LEDGER, entry);
    return;
  }
  if (!skillDir) die(USAGE, 2);
  if (opt.freeze) {
    writeFrozen(opt.freeze, skillDir, { model: opt.model, judgeModel: opt["judge-model"] });
    return console.log(`froze ${basename(resolve(skillDir))} at its current hashes in ${join(opt.freeze, "frozen.json")}; run and grade every proof run after this`);
  }
  if (opt.rerun) return rerun(skillDir, opt);
  if (opt.rescore) {
    const percent = Number(opt.rescore);
    const { entries } = readLedger(skillDir);
    const out = entries.filter((e) => e.kind === "proof").map((e) => ({ date: e.date, model: e.model, recorded: e.verdict, rescored: rescore(e, percent).verdict }));
    return console.log(opt.json ? JSON.stringify(out, null, 1) : out.map((x) => `${x.date} ${x.model}: ${x.recorded} -> ${x.rescored} at T ${percent}%`).join("\n"));
  }
  if (opt.stability) {
    const runsDoc = runsFrom(opt.stability);
    const counts = countsOf(runsDoc);
    const s = stabilityOf(counts);
    const hashes = hashesOf(skillDir, "proof");
    const entry = { schema: LEDGER_FORMAT, kind: "stability", date: new Date().toISOString().slice(0, 10), skill: skillName(skillDir), model: opt.model ?? runsDoc.model, client: opt.client ?? "claude-code", targets: readScope(skillDir).targets.models, content_hash: hashes.content, cases_hash: hashes.cases, writing_skills: contentHash(WRITING_SKILLS), ...s, cases: counts };
    console.log(opt.json ? JSON.stringify(entry, null, 1) : `stability · ${s.runs} runs per configuration\n3-run proofs: ${s.three.share * 100}% differ from ${s.three.modal}\n5-run proofs: ${s.five.share * 100}% differ from ${s.five.modal}\n${s.recommendation}`);
    if (opt.append) appendEntry(join(skillDir, "evals", "ledger.jsonl"), entry);
    return;
  }
  if (!opt.runs) die(USAGE, 2);
  const read = runsFrom(opt.runs, { baseline: opt["baseline-runs"] });
  // claude plugin eval's result doesn't name its judge; for results run by hand, --judge-model does.
  const runsDoc = opt["judge-model"] ? { ...read, judge_model: opt["judge-model"] } : read;
  record(skillDir, runsDoc, opt);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
