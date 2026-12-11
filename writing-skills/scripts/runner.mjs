// The one call site that knows which runner ran a skill's cases: Claude
// Code's `claude plugin eval` where its CLI is, or subagents (claude.ai has no
// CLI, Cowork has subagents). Everything else reads the skill-runs/v1
// document this module makes, so nothing else knows which runner ran
// (design: "The runner (Q-3)").
//
// Not a command: aggregate-benchmark.mjs and trigger-eval.mjs import it.
// Needs Node 22 or newer and nothing else. The functions are exported for
// runner.test.mjs (node --test).

import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { caseFiles, casesHash, contentHash, hashOf, heldOutFiles, heldOutHash, isDir, isWorkspace, readSkill } from "./skill.mjs";

export const RUNS_FORMAT = "skill-runs/v1";
export const CLI = "claude-plugin-eval";
export const SUBAGENTS = "subagents";
export const WRITING_SKILLS = resolve(import.meta.dirname, "..");

/** "claude-plugin-eval" when `claude plugin eval` answers here, else "subagents". */
export function detectRunner(exec = spawnSync) {
  const r = exec("claude", ["plugin", "eval", "--help"], { encoding: "utf8", timeout: 30_000 });
  return !r.error && r.status === 0 ? CLI : SUBAGENTS;
}

/**
 * The hash of the grader that judged a run's assertions: agents/grader.md for
 * subagents; for claude plugin eval, whose judge prompt isn't visible, the
 * runner and the judge model. A calibration (SC-49) holds for one grader hash:
 * on the CLI path, for the judge model, whichever Claude Code version ran it.
 * Entries and calibrations record that version, and the report says when
 * they differ.
 */
export function graderHash(runner, judgeModel = null) {
  if (runner === CLI) return hashOf(`claude plugin eval llm judge: ${judgeModel ?? "default"}`);
  return hashOf(readFileSync(join(WRITING_SKILLS, "agents", "grader.md")));
}

/** The grader hash of a runs document: whichever runner and judge graded it. */
export const graderHashOf = (runsDoc) => graderHash(runsDoc.runner, runsDoc.judge_model);

/**
 * The next iteration folder in the skill's workspace, <skill>-workspace/
 * iteration-N beside the skill, created. Outputs, traces and results live
 * there, never in the skill.
 */
export function nextIteration(skillDir) {
  const dir = resolve(skillDir);
  const ws = join(dir, "..", `${basename(dir)}-workspace`);
  mkdirSync(ws, { recursive: true });
  const n = Math.max(0, ...readdirSync(ws).map((e) => Number(e.match(/^iteration-(\d+)$/)?.[1] ?? 0)));
  const out = join(ws, `iteration-${n + 1}`);
  mkdirSync(out, { recursive: true });
  return out;
}

/** The hashes a proof is frozen at, taken before any run (SC-21). */
export function freeze(skillDir, { heldOut = false } = {}) {
  return {
    content_hash: contentHash(skillDir),
    cases_hash: heldOut ? heldOutHash(skillDir) : casesHash(skillDir),
    frozen_at: new Date().toISOString(),
  };
}

// --- claude plugin eval ----------------------------------------------------------

/**
 * A temporary skills-directory plugin for claude plugin eval: the skill (less
 * evals/ and its workspace) and its neighbours under skills/, and the cases
 * under evals/. `cases` is a folder of case folders, or { name: files } to
 * write. Returns the plugin's folder.
 */
export function buildPlugin({ skillDir, neighbours = [], cases = null, name = "writing-skills-eval" }) {
  const root = mkdtempSync(join(tmpdir(), "writing-skills-plugin-"));
  mkdirSync(join(root, ".claude-plugin"), { recursive: true });
  writeFileSync(join(root, ".claude-plugin", "plugin.json"), `${JSON.stringify({ name, version: "0.0.0", description: "Temporary plugin for a writing-skills eval" })}\n`);
  const copySkill = (dir) =>
    cpSync(dir, join(root, "skills", basename(resolve(dir))), {
      recursive: true,
      filter: (src) => !(resolve(src) === resolve(dir, "evals") || isWorkspace(basename(src))),
    });
  if (skillDir) copySkill(skillDir);
  for (const n of neighbours) copySkill(n);
  mkdirSync(join(root, "evals"), { recursive: true });
  if (typeof cases === "string") cpSync(cases, join(root, "evals"), { recursive: true, filter: (src) => basename(src) !== "results" });
  else if (cases) {
    for (const [c, files] of Object.entries(cases)) {
      for (const [rel, text] of Object.entries(files)) {
        mkdirSync(join(root, "evals", c, rel, ".."), { recursive: true });
        writeFileSync(join(root, "evals", c, rel), text);
      }
    }
  }
  return root;
}

/** The development cases of a skill as a folder claude plugin eval can read, or its held-out cases. */
export function casesFolder(skillDir, { heldOut = false } = {}) {
  const src = heldOut ? join(skillDir, "evals", "held-out") : join(skillDir, "evals");
  const out = mkdtempSync(join(tmpdir(), "writing-skills-cases-"));
  for (const f of heldOut ? heldOutFiles(skillDir) : caseFiles(skillDir)) {
    mkdirSync(join(out, f, ".."), { recursive: true });
    cpSync(join(src, f), join(out, f));
  }
  return out;
}

/**
 * True when a case under <pluginDir>/evals names a scaffold_script in its
 * case.yaml. claude plugin eval runs those scripts as you, outside the
 * sandbox, and only with --scaffold.
 */
export function casesNeedScaffold(pluginDir) {
  const evals = join(pluginDir, "evals");
  if (!existsSync(evals)) return false;
  return readdirSync(evals, { recursive: true })
    .filter((f) => basename(f) === "case.yaml")
    .some((f) => /^\s*scaffold_script\s*:/m.test(readFileSync(join(evals, f), "utf8")));
}

/** The argv of a claude plugin eval call. `--max-cost-usd` is required: live runs cost money. */
export function pluginEvalArgs({ pluginDir, runs, ablation = "with-without", model = null, judgeModel = null, maxCostUsd, json, caseGlob = null, concurrency = 4, keepTemp = false, outputDir = null, allowTools = [], scaffold = false }) {
  if (!(maxCostUsd > 0)) throw new Error("a claude plugin eval call needs --max-cost-usd: live runs cost money");
  const args = ["plugin", "eval", pluginDir, "--trust-plugin", "--no-publish", "--runs", String(runs), "--ablation", ablation, "--max-cost-usd", String(maxCostUsd), "-j", String(concurrency)];
  if (model) args.push("--model", model);
  if (judgeModel) args.push("--judge-model", judgeModel);
  if (caseGlob) args.push("--case", caseGlob);
  // The tools the skill's cases need (evals/scope.json "tools"), granted for every case.
  if (allowTools.length) args.push("--allow-tools", ...allowTools);
  // A case's scaffold_script (a git repository, files the run may change) runs only with --scaffold.
  if (scaffold) args.push("--scaffold");
  // Kept sandboxes hold each run's trace (tokens, the reply) and the files it wrote.
  if (keepTemp) args.push("--keep-temp");
  if (outputDir) args.push("--output-dir", outputDir);
  args.push("--json", json);
  return args;
}

/**
 * Runs claude plugin eval and returns its result document. Exit 1 (a case
 * under the threshold) is normal; a missing or unreadable document throws
 * with the CLI's stderr.
 */
export function runPluginEval(opts, exec = spawnSync) {
  const json = opts.json ?? join(opts.outputDir ?? mkdtempSync(join(tmpdir(), "writing-skills-result-")), "result.json");
  if (opts.outputDir) mkdirSync(opts.outputDir, { recursive: true });
  const args = pluginEvalArgs({ scaffold: casesNeedScaffold(opts.pluginDir), ...opts, json });
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== "CLAUDECODE"));
  const r = exec("claude", args, { encoding: "utf8", env, maxBuffer: 64 * 1024 * 1024 });
  if (r.error) throw new Error(`could not run claude plugin eval: ${r.error.message}`, { cause: r.error });
  if (!existsSync(json)) throw new Error(`claude plugin eval exited ${r.status} without a result document\nstderr: ${String(r.stderr).slice(-2000)}`);
  let result = JSON.parse(readFileSync(json, "utf8"));
  if (opts.outputDir) {
    // Traces and outputs move into the iteration, and the result points there, so they outlive the temp folder.
    result = preserveRuns(result, opts.outputDir);
    writeFileSync(json, `${JSON.stringify(result, null, 1)}\n`);
  }
  return { result, status: r.status, stderr: r.stderr, args };
}

/**
 * Copies every run's trace and the files it wrote (its sandbox's
 * sealed/home/cwd) into <iteration>/runs/<case>/<arm>-<n>/, so they outlive
 * the temp folder, and returns the result with each tracePath pointing at the
 * copy. The copy stays sealed (mode 000) as claude plugin eval sealed the
 * source, which is sealed again after copying; symbolic links aren't copied.
 */
export function preserveRuns(result, iterationDir, warn = (message) => console.error(`writing-skills: ${message}`)) {
  const out = structuredClone(result);
  for (const c of out.cases ?? []) {
    for (const [arm, runs] of Object.entries(c.arms ?? {})) {
      runs.forEach((run, i) => {
        if (!run.tracePath || !existsSync(run.tracePath)) return;
        // A paid proof is never lost to a copy: a run that can't be copied warns and keeps its trace where it was.
        const dest = join(iterationDir, "runs", c.name, `${arm}-${i + 1}`);
        try {
          run.tracePath = copyRun(run.tracePath, dest);
        } catch (error) {
          // Nothing the plugin under test wrote is left open: the partial copy goes, or is sealed, before the warning.
          const left = discardCopy(dest);
          warn(`could not copy run ${c.name}/${arm}-${i + 1} into the iteration: ${error.message}; its trace stays at ${run.tracePath}${left ? `; ${left}` : ""}`);
        }
      });
    }
  }
  return out;
}

/**
 * Removes a run's partial copy; if it can't, seals what it copied of the run's
 * files. Returns a note for the warning when something is left, else null.
 */
function discardCopy(dest) {
  if (!existsSync(dest)) return null;
  const sealed = join(dest, "sealed");
  try {
    if (existsSync(sealed)) chmodSync(sealed, 0o700);
    rmSync(dest, { recursive: true, force: true });
    return null;
  } catch (error) {
    try {
      if (existsSync(sealed)) chmodSync(sealed, 0o000);
      return `the partial copy at ${dest} could not be removed (${error.message}) and is sealed`;
    } catch (sealError) {
      return `the partial copy at ${dest} could not be removed (${error.message}) or sealed (${sealError.message}): remove it by hand`;
    }
  }
}

/** Copies one run's trace and sealed/home/cwd into dest, sealed; returns the copied trace's path. */
function copyRun(tracePath, dest) {
  const source = join(dirname(tracePath), "..");
  mkdirSync(join(dest, "out"), { recursive: true });
  cpSync(tracePath, join(dest, "out", "trace.jsonl"));
  const sealed = join(source, "sealed");
  if (existsSync(sealed)) {
    const mode = statSync(sealed).mode & 0o777;
    chmodSync(sealed, 0o700);
    try {
      const cwd = join(sealed, "home", "cwd");
      if (existsSync(cwd)) cpSync(cwd, join(dest, "sealed", "home", "cwd"), { recursive: true, filter: (src) => !lstatSync(src).isSymbolicLink() });
      else mkdirSync(join(dest, "sealed"), { recursive: true });
    } finally {
      chmodSync(sealed, mode);
    }
    chmodSync(join(dest, "sealed"), 0o000);
  }
  return join(dest, "out", "trace.jsonl");
}

/** A run's tokens from its trace's last `result` line, or null when the trace is gone. */
export function traceTokens(tracePath) {
  try {
    const lines = readFileSync(tracePath, "utf8").trim().split("\n");
    for (let i = lines.length - 1; i >= 0; i--) {
      const e = JSON.parse(lines[i]);
      if (e.type === "result" && e.usage) {
        const u = e.usage;
        return (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.output_tokens ?? 0);
      }
    }
  } catch {
    return null; // expected: claude plugin eval removes traces unless --keep-temp
  }
  return null;
}

/** The first tool a run called, from its trace, or null. */
export function traceFirstTool(tracePath) {
  try {
    for (const line of readFileSync(tracePath, "utf8").split("\n")) {
      if (!line.trim()) continue;
      const e = JSON.parse(line);
      for (const b of e.type === "assistant" && Array.isArray(e.message?.content) ? e.message.content : []) if (b.type === "tool_use") return { name: b.name, input: b.input };
    }
  } catch {
    return null; // expected: no trace kept
  }
  return null;
}

const runOf = (run, tokensOf) => ({
  passes: Object.fromEntries(run.graders.filter((g) => g.scored !== false).map((g) => [g.name, g.passed === true])),
  indicators: Object.fromEntries(run.graders.filter((g) => g.scored === false).map((g) => [g.name, g.passed === true])),
  tokens: tokensOf(run.tracePath),
  seconds: run.durationSeconds ?? null,
  started_at: run.startedAt ?? null,
  cost_usd: (run.costUsd ?? 0) + (run.judgeCostUsd ?? 0),
  error: run.error ?? null,
  skipped_paid_graders: run.skippedPaidGraders === true,
});

/**
 * A claude plugin eval result as skill-runs/v1. Under with-without the
 * without-arm is the baseline; a second single-arm result (`baseline`) is the
 * previous version's runs. Graders with `scored: false` (the Skill indicator)
 * are not assertions.
 */
export function fromPluginEval(result, { baseline = null, tokensOf = traceTokens, judgeModel = null } = {}) {
  const base = baseline ? new Map(baseline.cases.map((c) => [c.name, c])) : null;
  return {
    format: RUNS_FORMAT,
    runner: CLI,
    model: result.suite?.modelOverride ?? null,
    claude_version: result.claudeVersion ?? null,
    judge_model: judgeModel,
    partial: result.partial === true || baseline?.partial === true,
    partial_reason: result.partialReason ?? baseline?.partialReason ?? null,
    cost_usd: (result.costUsd ?? 0) + (baseline?.costUsd ?? 0),
    cases: result.cases.map((c) => ({
      name: c.name,
      runs: {
        with: (c.arms.with ?? []).map((r) => runOf(r, tokensOf)),
        baseline: (base ? base.get(c.name)?.arms.with ?? [] : c.arms.without ?? []).map((r) => runOf(r, tokensOf)),
      },
    })),
  };
}

const readJsonFile = (p) => JSON.parse(readFileSync(p, "utf8"));
const dirs = (p) => (isDir(p) ? readdirSync(p).sort().filter((n) => isDir(join(p, n))) : []);

/**
 * A skill-creator workspace iteration (eval-N/<config>/run-N/grading.json and
 * timing.json) as skill-runs/v1. with_skill and new_skill are the skill;
 * without_skill and old_skill the baseline.
 */
export function fromWorkspace(iterationDir) {
  const WITH = new Set(["with_skill", "new_skill"]);
  const BASE = new Set(["without_skill", "old_skill"]);
  const root = isDir(join(iterationDir, "runs")) ? join(iterationDir, "runs") : iterationDir;
  const cases = [];
  for (const e of dirs(root).filter((n) => n.startsWith("eval-"))) {
    const evalDir = join(root, e);
    const meta = existsSync(join(evalDir, "eval_metadata.json")) ? readJsonFile(join(evalDir, "eval_metadata.json")) : {};
    const name = meta.eval_name ?? meta.name ?? e.replace(/^eval-\d+-?/, "") ?? e;
    const runs = { with: [], baseline: [] };
    for (const config of dirs(evalDir)) {
      const side = WITH.has(config) ? "with" : BASE.has(config) ? "baseline" : null;
      if (!side) continue;
      for (const r of dirs(join(evalDir, config)).filter((n) => /^run-\d+$/.test(n)).sort((a, b) => a.split("-")[1] - b.split("-")[1])) {
        const runDir = join(evalDir, config, r);
        if (!existsSync(join(runDir, "grading.json"))) throw new Error(`${runDir} has no grading.json: grade every run before the verdict`);
        const grading = readJsonFile(join(runDir, "grading.json"));
        const timing = existsSync(join(runDir, "timing.json")) ? readJsonFile(join(runDir, "timing.json")) : grading.timing ?? {};
        runs[side].push({
          passes: Object.fromEntries((grading.expectations ?? []).map((x) => [x.text, x.passed === true])),
          indicators: {},
          tokens: timing.total_tokens ?? null,
          seconds: timing.total_duration_seconds ?? (timing.duration_ms != null ? timing.duration_ms / 1000 : null),
          cost_usd: null,
          error: null,
          graded_at: statSync(join(runDir, "grading.json")).mtime.toISOString(),
        });
      }
    }
    cases.push({ name: name || e, runs });
  }
  const frozen = existsSync(join(iterationDir, "frozen.json")) ? readJsonFile(join(iterationDir, "frozen.json")) : null;
  return { format: RUNS_FORMAT, runner: SUBAGENTS, model: frozen?.model ?? null, judge_model: null, partial: false, ...(frozen ? { frozen } : {}), cases };
}

/**
 * Reads runs from a skill-runs/v1 file, a claude plugin eval result file, or
 * a workspace iteration folder, as skill-runs/v1.
 */
export function readRuns(path, { baseline = null } = {}) {
  // An iteration folder --rerun wrote holds the claude plugin eval result; a subagent iteration doesn't.
  if (isDir(path) && existsSync(join(path, "result.json"))) return readRuns(join(path, "result.json"), { baseline });
  if (isDir(path)) return fromWorkspace(path);
  const doc = readJsonFile(path);
  if (doc.format === RUNS_FORMAT) return doc;
  if (doc.schemaVersion === 1 && Array.isArray(doc.cases)) {
    // A frozen.json beside the result (--rerun, or aggregate-benchmark.mjs --freeze <dir>) says when the runs
    // were frozen, and which model and judge they were pinned to.
    const frozenPath = join(path, "..", "frozen.json");
    const frozen = existsSync(frozenPath) ? readJsonFile(frozenPath) : null;
    // A proof records only the model that ran it. The judge can't be checked: the result doesn't name it.
    const base = baseline ? readJsonFile(baseline) : null;
    for (const [what, d] of [["result", doc], ["baseline result", base]]) {
      const ran = d ? (d.suite?.modelOverride ?? null) : undefined;
      if (frozen?.model && ran !== undefined && ran !== frozen.model) {
        throw new Error(`the runs were frozen for ${frozen.model}, but the ${what} ${ran ? `ran on ${ran}` : "names no model"}: run claude plugin eval with --model ${frozen.model}, or freeze again`);
      }
    }
    const runs = fromPluginEval(doc, { baseline: base, judgeModel: frozen?.judge_model ?? null });
    return { ...runs, ...(frozen ? { frozen } : {}), model: runs.model ?? frozen?.model ?? null };
  }
  throw new Error(`${path} is neither skill-runs/v1, a claude plugin eval result nor a workspace iteration folder`);
}

/** The skill's name, from its SKILL.md or its folder. */
export const skillName = (dir) => readSkill(dir)?.fields?.name ?? basename(resolve(dir));
