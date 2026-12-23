// Tests for aggregate-benchmark.mjs. Worked examples 1 and 3 of
// docs/design/writing-skills.md are reproduced exactly. Nothing here runs a
// model. Run from the repository root with: node --test

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  attemptOf,
  buildEntry,
  calibrated,
  calibrationEntry,
  caseOf,
  combinations,
  countsOf,
  drawCalibration,
  judgementsOf,
  formatCalibration,
  formatReport,
  hashesOf,
  labelsOf,
  refusal,
  rescore,
  stabilityOf,
  thresholdOf,
  tierOf,
  rerunCommand,
  verdictOf,
  writeFrozen,
} from "./aggregate-benchmark.mjs";
import { tree } from "./fixtures/tree.mjs";
import { CLI, freeze, fromPluginEval, fromWorkspace, graderHash, graderHashOf } from "./runner.mjs";
import { readLedger, readScope } from "./skill.mjs";

const SCRIPT = join(import.meta.dirname, "aggregate-benchmark.mjs");

/**
 * Runs whose per-run pass counts are the table's, failing assertions in turn
 * across all six runs, so that an assertion passes every run of both only when
 * fewer failures than assertions leave it so.
 */
function runsFor(a, withCounts, baseCounts, { tokens = [0, 0], seconds = [0, 0] } = {}) {
  const ids = Array.from({ length: a }, (_, i) => `assertion-${i + 1}`);
  let next = 0;
  const run = (k, side) => {
    const failing = new Set();
    for (let f = 0; f < a - k; f++) failing.add((next + f) % a);
    next = (next + (a - k)) % a;
    return { passes: Object.fromEntries(ids.map((id, i) => [id, !failing.has(i)])), tokens: tokens[side], seconds: seconds[side], cost_usd: 0.1 };
  };
  return { with: withCounts.map((k) => run(k, 0)), baseline: baseCounts.map((k) => run(k, 1)) };
}

const runsDoc = (rows, cost, extra = {}) => ({
  format: "skill-runs/v1",
  runner: "subagents",
  model: null,
  cases: rows.map(([name, a, w, b]) => ({ name, runs: runsFor(a, w, b, cost) })),
  ...extra,
});

const skillDir = (name, scope = null) =>
  join(tree({ [`${name}/SKILL.md`]: `---\nname: ${name}\ndescription: Use when testing.\n---\n`, [`${name}/evals/case/prompt.md`]: "p", ...(scope ? { [`${name}/evals/scope.json`]: JSON.stringify(scope) } : {}) }), name);

// Worked example 1: release-notes, general-purpose, on claude-sonnet-5-5 against no skill.
const EXAMPLE_1 = [
  ["groups-by-component", 4, [4, 4, 3], [2, 2, 1]],
  ["drops-internal-ticket-ids", 5, [4, 5, 5], [3, 3, 4]],
  ["breaking-change-first", 4, [3, 3, 4], [2, 3, 2]],
  ["single-pr", 4, [4, 4, 4], [4, 4, 4]],
  ["empty-release", 5, [3, 3, 4], [4, 4, 4]],
];
const COST_1 = { tokens: [41200, 30100], seconds: [52, 38] };

// Worked example 3: pdf-forms on model-b, a new target; each case has 4 assertions.
const EXAMPLE_3 = [
  ["fills-checkbox-fields", 4, [4, 4, 4], [4, 4, 4]],
  ["flattens-before-signing", 4, [4, 4, 4], [4, 4, 4]],
  ["handles-encrypted-pdf", 4, [3, 4, 3], [3, 3, 3]],
  ["preserves-fonts", 4, [3, 3, 2], [3, 3, 3]],
  ["multi-page-tables", 4, [4, 3, 3], [3, 3, 3]],
];
const COST_3 = { tokens: [41300, 30200], seconds: [49, 40] };

function entryFor(dir, rows, cost, opts = {}) {
  const hashes = hashesOf(dir, opts.tier ?? "proof");
  const doc = runsDoc(rows, cost, { frozen: freeze(dir, { heldOut: opts.tier === "held-out" }) });
  return buildEntry({ runsDoc: doc, skillDir: dir, tier: opts.tier ?? "proof", model: opts.model, client: "claude-code", scope: readScope(dir), entries: opts.entries ?? [], hashes, baseline: "none", date: opts.date ?? "2026-12-08" });
}

describe("SC-19: each case is decided from integer pass counts, never pooled runs", () => {
  it("T = max(2, ⌈0.2 × a × r⌉) in integers", () => {
    assert.equal(thresholdOf(4, 3), 3);
    assert.equal(thresholdOf(5, 3), 3);
    assert.equal(thresholdOf(1, 3), 2);
    assert.equal(thresholdOf(10, 3), 6, "0.2 × 10 × 3 is 6.000000000000001 in floating point");
    assert.equal(thresholdOf(10, 3, 25), 8);
  });
  it("a 10-assertion case at 3 against 1 per run wins at W − B = T = 6", () => {
    const c = { a: 10, r: 3, W: 9, B: 3, with: [3, 3, 3], baseline: [1, 1, 1], assertions: {} };
    assert.deepEqual([caseOf(c).delta, caseOf(c).T, caseOf(c).result], [6, 6, "win"]);
    assert.equal(caseOf({ ...c, W: 8, with: [3, 3, 2] }).result, "tie");
  });
  it("regression on any loss; uplift on half the cases won, rounded up; no uplift when all tie", () => {
    const c = (W, B) => ({ a: 4, r: 3, W, B, with: [], baseline: [] });
    assert.equal(verdictOf({ x: c(12, 0), y: c(0, 12) }).verdict, "regression");
    assert.equal(verdictOf({ x: c(12, 0), y: c(6, 6), z: c(6, 6) }).verdict, "inconclusive", "1 of 3 is under half rounded up");
    assert.equal(verdictOf({ x: c(12, 0), y: c(12, 0), z: c(6, 6) }).verdict, "uplift shown");
    assert.equal(verdictOf({ x: c(6, 6), y: c(7, 6) }).verdict, "no uplift");
  });
});

describe("SC-22: the verdict step flags saturated and slipped cases, and non-discriminating assertions", () => {
  it("flags each, and noisy cases", () => {
    const counts = countsOf(runsDoc(EXAMPLE_1, COST_1));
    const v = verdictOf(counts);
    assert.ok(v.results["single-pr"].saturated);
    assert.equal(v.results["single-pr"].constant.length, 4);
    assert.ok(v.results["empty-release"].slipped);
    for (const name of ["groups-by-component", "drops-internal-ticket-ids", "breaking-change-first", "empty-release"]) {
      assert.deepEqual(v.results[name].constant, [], `${name}: no assertion outside single-pr passes in all six runs`);
    }
    assert.ok(caseOf({ a: 4, r: 3, W: 7, B: 6, with: [4, 0, 3], baseline: [2, 2, 2] }).noisy);
  });
});

describe("worked example 1: a new preference skill earns uplift shown, one case on the boundary", () => {
  const dir = skillDir("release-notes");
  const entry = entryFor(dir, EXAMPLE_1, COST_1, { model: "claude-sonnet-5-5" });
  it("prints the design's report exactly", () => {
    assert.equal(
      formatReport(entry),
      `release-notes · proof · claude-sonnet-5-5 · baseline: none · attempt 1
verdict: uplift shown (3 wins, 2 ties, 0 losses of 5 cases)
labels: uncalibrated, development cases only
  single-pr       tie  saturated; 4 assertions pass in every run of both
  empty-release   tie  slipped: 10 passes with the skill, 12 without
cost: with the skill 41,200 tokens and 52 s per run; baseline 30,100 tokens and 38 s`,
    );
  });
  it("wins breaking-change-first at exactly T", () => {
    const x = verdictOf(entry.cases).results["breaking-change-first"];
    assert.deepEqual([x.delta, x.T, x.result], [3, 3, "win"]);
  });
  it("pools to 57 and 46 of 66, the +0.17 today's aggregation reports", () => {
    const W = Object.values(entry.cases).reduce((s, c) => s + c.W, 0);
    const B = Object.values(entry.cases).reduce((s, c) => s + c.B, 0);
    const total = Object.values(entry.cases).reduce((s, c) => s + c.a * c.r, 0);
    assert.deepEqual([W, B, total, ((W - B) / total).toFixed(2)], [57, 46, 66, "0.17"]);
  });
  it("prints the held-out cases apart, without an attempt", () => {
    const rows = [
      ["links-each-pr", 4, [4, 4, 4], [2, 1, 2]],
      ["skips-revert-pairs", 5, [3, 4, 3], [3, 3, 3]],
    ];
    const held = entryFor(dir, rows, { tokens: [39800, 29400], seconds: [50, 37] }, { model: "claude-sonnet-5-5", tier: "held-out" });
    assert.equal(
      formatReport(held),
      `release-notes · held-out · claude-sonnet-5-5 · baseline: none
verdict: uplift shown (1 win, 1 tie, 0 losses of 2 cases)
labels: uncalibrated
cost: with the skill 39,800 tokens and 50 s per run; baseline 29,400 tokens and 37 s`,
    );
    assert.equal(held.kind, "held-out");
  });
});

describe("worked example 3: a new target model finds no uplift", () => {
  const dir = skillDir("pdf-forms", { targets: { models: ["model-a", "model-b"], clients: [] } });
  const previous = { ...entryFor(dir, EXAMPLE_1, COST_1, { model: "model-a", date: "2026-11-02" }), verdict: "uplift shown" };
  const entry = entryFor(dir, EXAMPLE_3, COST_3, { model: "model-b", tier: "release", entries: [previous] });
  it("prints the design's report exactly", () => {
    assert.equal(
      formatReport(entry, { entries: [previous] }),
      `pdf-forms · release · model-b · baseline: none · attempt 1
verdict: no uplift (0 wins, 5 ties, 0 losses of 5 cases)
labels: development cases only
  fills-checkbox-fields     tie  saturated; 4 assertions pass in every run of both
  flattens-before-signing   tie  saturated; 4 assertions pass in every run of both
  preserves-fonts           tie  slipped: 8 passes with the skill, 9 without
cost: with the skill 41,300 tokens and 49 s per run; baseline 30,200 tokens and 40 s
previous on model-a: uplift shown (2026-11-02)`,
    );
  });
});

describe("SC-51: a proof entry records W, B, a and r and the passes per run and per assertion", () => {
  it("from which T, the results, the verdict and its flags are recomputed", () => {
    const entry = entryFor(skillDir("release-notes"), EXAMPLE_1, COST_1, { model: "m" });
    assert.deepEqual(
      { ...entry.cases["groups-by-component"], assertions: undefined },
      { a: 4, r: 3, W: 11, B: 5, with: [4, 4, 3], baseline: [2, 2, 1], assertions: undefined },
    );
    const round = JSON.parse(JSON.stringify(entry));
    assert.deepEqual(rescore(round), verdictOf(countsOf(runsDoc(EXAMPLE_1, COST_1))));
  });
  it("re-scores a past entry when T widens to 25%", () => {
    const entry = entryFor(skillDir("release-notes"), EXAMPLE_1, COST_1, { model: "m" });
    assert.equal(rescore(entry).verdict, "uplift shown");
    const wide = rescore(entry, 25);
    assert.deepEqual([wide.results["drops-internal-ticket-ids"].T, wide.results["drops-internal-ticket-ids"].result], [4, "win"], "+4 wins at exactly the widened T");
    assert.equal(wide.results["breaking-change-first"].T, 3, "⌈0.25 × 12⌉ is still 3");
    const narrow = { ...entry, cases: { ...entry.cases, "drops-internal-ticket-ids": { ...entry.cases["drops-internal-ticket-ids"], W: 13, with: [4, 4, 5] } } };
    assert.equal(rescore(narrow, 25).results["drops-internal-ticket-ids"].result, "tie", "+3 wins at T = 3 and ties at T = 4");
  });
});

describe("SC-32 and SC-44: entries hold numbers, ids and hashes only, with the hashes, model, client and targets", () => {
  it("records no outputs, transcripts or input files", () => {
    const entry = entryFor(skillDir("release-notes", { targets: { models: ["m"], clients: ["claude-code"] } }), EXAMPLE_1, COST_1, { model: "m" });
    for (const k of ["content_hash", "cases_hash", "model", "client", "targets"]) assert.ok(k in entry, k);
    assert.deepEqual(entry.targets, ["m"]);
    const allowed = new Set(["schema", "kind", "tier", "date", "skill", "model", "client", "targets", "runner", "claude_version", "judge_model", "content_hash", "cases_hash", "grader", "writing_skills", "baseline", "attempt", "percent", "verdict", "labels", "cases", "tokens", "seconds", "cost_usd"]);
    assert.deepEqual(Object.keys(entry).filter((k) => !allowed.has(k)), []);
    const strings = JSON.stringify(entry.cases).match(/"[^"]*"/g).map((s) => s.slice(1, -1));
    assert.ok(strings.every((s) => /^[\w-]+$/.test(s)), "case data is names and numbers");
  });
});

describe("SC-52: a proof entry records the grader prompt's hash and writing-skills' version", () => {
  it("hashes agents/grader.md for subagents, the judge for claude plugin eval", () => {
    const entry = entryFor(skillDir("release-notes"), EXAMPLE_1, COST_1, { model: "m" });
    assert.equal(entry.grader, graderHash("subagents"));
    assert.match(entry.writing_skills, /^sha256:[0-9a-f]{64}$/);
    assert.notEqual(graderHash("claude-plugin-eval", "claude-haiku-5-5"), graderHash("claude-plugin-eval", "claude-sonnet-5-5"));
    assert.equal(graderHashOf({ runner: "claude-plugin-eval", judge_model: "j", claude_version: "2.1.337" }), graderHashOf({ runner: "claude-plugin-eval", judge_model: "j", claude_version: "2.1.400" }), "a calibration holds for the judge model, whatever the Claude Code version");
    assert.notEqual(graderHash("claude-plugin-eval", "claude-haiku-5-5"), graderHash("subagents"));
  });
});

describe("SC-49: uplift shown is uncalibrated unless writing-skills' ledger holds a passing calibration for the entry's grader hash", () => {
  it("computes the label per entry", () => {
    const entry = { verdict: "uplift shown", grader: "sha256:g1", labels: [] };
    const pass = { kind: "calibration", grader: "sha256:g1", judgements: 30, agreements: 27 };
    assert.deepEqual(labelsOf(entry, []), ["uncalibrated"]);
    assert.deepEqual(labelsOf(entry, [pass]), []);
    assert.deepEqual(labelsOf(entry, [{ ...pass, agreements: 26 }]), ["uncalibrated"]);
    assert.deepEqual(labelsOf({ ...entry, grader: "sha256:g2" }, [pass]), ["uncalibrated"], "a changed grader prompt needs a new calibration");
    assert.ok(calibrated("sha256:g1", [pass]));
  });
});

describe("SC-49: on the claude plugin eval path a calibration holds for the judge model", () => {
  const pass = (version) => ({ kind: "calibration", grader: graderHash(CLI, "claude-haiku-5-5"), judgements: 30, agreements: 28, claude_version: version });
  const entry = (version, judge = "claude-haiku-5-5") => ({ verdict: "uplift shown", grader: graderHash(CLI, judge), claude_version: version, labels: [] });
  it("says which Claude Code version it was calibrated on when the proof's differs", () => {
    assert.deepEqual(labelsOf(entry("2.1.340"), [pass("2.1.337")]), ["calibrated on 2.1.337"]);
    assert.deepEqual(labelsOf(entry("2.1.340"), [pass("2.1.337"), pass("2.1.340")]), [], "a calibration on the same version needs no note");
  });
  it("is uncalibrated only when no calibration matches the judge", () => {
    assert.deepEqual(labelsOf(entry("2.1.340", "claude-sonnet-5-5"), [pass("2.1.340")]), ["uncalibrated"]);
  });
  it("records the Claude Code version in the calibration", () => {
    const draw = drawCalibration({ ...runsDoc(EXAMPLE_1, COST_1), runner: CLI, judge_model: "claude-haiku-5-5", claude_version: "2.1.337" }, { seed: 4 });
    const filled = { ...draw.sheet, items: draw.sheet.items.map((i, k) => ({ ...i, person: draw.key.answers[k].grader, cares: true })) };
    const c = calibrationEntry(judgementsOf(filled, draw.key), { grader: filled.grader, claudeVersion: filled.claude_version });
    assert.deepEqual([c.grader, c.claude_version], [graderHash(CLI, "claude-haiku-5-5"), "2.1.337"]);
  });
  it("takes --judge-model for --rerun, which passes it on, and for --runs run by hand", () => {
    const out = execFileSync(process.execPath, [SCRIPT, skillDir("release-notes"), "--rerun", "--dry-run", "--model", "m", "--judge-model", "claude-haiku-5-5", "--max-cost-usd", "3"], { encoding: "utf8" });
    assert.match(out, /would run: claude plugin eval .* --judge-model claude-haiku-5-5/);
    assert.match(out, /one command for CI: node .* --judge-model claude-haiku-5-5/);
    const dir = skillDir("release-notes");
    const result = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "plugin-eval-result.json"), "utf8"));
    const resultDir = tree({ "result.json": JSON.stringify(result) });
    writeFileSync(join(resultDir, "frozen.json"), JSON.stringify({ ...freeze(dir), frozen_at: "2026-12-10T13:00:00.000Z" }));
    const doc = JSON.parse(execFileSync(process.execPath, [SCRIPT, dir, "--runs", join(resultDir, "result.json"), "--judge-model", "claude-haiku-5-5", "--model", "m", "--json"], { encoding: "utf8" }));
    assert.deepEqual([doc.entry.judge_model, doc.entry.claude_version, doc.entry.grader], ["claude-haiku-5-5", "2.1.337", graderHash(CLI, "claude-haiku-5-5")]);
  });
});

describe("SC-49: a pinned judge reaches the calibration", () => {
  /** A claude plugin eval result of a proof: 5 cases x 3 runs per arm, two assertions, the skill winning, started after the freeze. */
  function proofResult() {
    const started = new Date(Date.now() + 60_000).toISOString();
    const run = (passes) => ({ startedAt: started, durationSeconds: 10, costUsd: 0.1, graders: [{ name: "a1", passed: passes > 0, scored: true }, { name: "a2", passed: passes > 1, scored: true }, { name: "skill-fired", passed: true, scored: false }] });
    return {
      schemaVersion: 1,
      claudeVersion: "2.1.337",
      suite: { modelOverride: "claude-sonnet-5-5" },
      cases: ["c1", "c2", "c3", "c4", "c5"].map((name) => ({ name, arms: { with: [run(2), run(2), run(2)], without: [run(0), run(0), run(0)] } })),
    };
  }
  it("records the judge from the iteration --rerun froze, draws from it without flags, and the calibration clears uncalibrated on that proof", () => {
    const dir = skillDir("release-notes");
    const iteration = join(dir, "..", "release-notes-workspace", "iteration-1");
    writeFrozen(iteration, dir, { model: "claude-sonnet-5-5", judgeModel: "judge-x" });
    writeFileSync(join(iteration, "result.json"), JSON.stringify(proofResult()));
    execFileSync(process.execPath, [SCRIPT, dir, "--runs", iteration, "--append"], { encoding: "utf8" });
    const [proof] = readLedger(dir).entries;
    assert.deepEqual([proof.judge_model, proof.verdict, proof.grader], ["judge-x", "uplift shown", graderHash(CLI, "judge-x")]);
    const sheetPath = join(iteration, "sheet.json");
    execFileSync(process.execPath, [SCRIPT, "--draw-calibration", iteration, "--out", sheetPath]);
    const sheet = JSON.parse(readFileSync(sheetPath, "utf8"));
    const key = JSON.parse(readFileSync(join(iteration, "sheet.key.json"), "utf8"));
    assert.equal(sheet.judge_model, "judge-x");
    sheet.items = sheet.items.map((i, k) => ({ ...i, person: key.answers[k].grader, cares: true }));
    writeFileSync(sheetPath, JSON.stringify(sheet));
    const own = join(iteration, "own-ledger.jsonl");
    execFileSync(process.execPath, [SCRIPT, "--calibrate", sheetPath, "--ledger", own, "--append"]);
    const calibrations = readFileSync(own, "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.ok(!labelsOf(proof, calibrations).includes("uncalibrated"));
    assert.ok(labelsOf(proof, []).includes("uncalibrated"));
  });
  it("refuses, from the command, results that ran on another model than the freeze records", () => {
    const dir = skillDir("release-notes");
    const iteration = join(dir, "..", "release-notes-workspace", "iteration-1");
    writeFrozen(iteration, dir, { model: "claude-haiku-5-5", judgeModel: "judge-x" });
    writeFileSync(join(iteration, "result.json"), JSON.stringify(proofResult()));
    const r = spawnSync(process.execPath, [SCRIPT, dir, "--runs", iteration], { encoding: "utf8" });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /^aggregate-benchmark: the runs were frozen for claude-haiku-5-5, but the result ran on claude-sonnet-5-5/);
  });
  it("honours --judge-model on --draw-calibration for results run by hand", () => {
    const dir = tree({ "result.json": JSON.stringify(proofResult()) });
    execFileSync(process.execPath, [SCRIPT, "--draw-calibration", join(dir, "result.json"), "--out", join(dir, "s.json"), "--judge-model", "judge-y"]);
    assert.equal(JSON.parse(readFileSync(join(dir, "s.json"), "utf8")).grader, graderHash(CLI, "judge-y"));
  });
});

describe("SC-58 and SC-59: the calibration asks whether each assertion matters, and proposes deleting those that don't", () => {
  it("draws 30 results without the grader's answers, then counts agreements and the assertions nobody would care about", () => {
    const doc = runsDoc(EXAMPLE_1, COST_1);
    const { sheet, key } = drawCalibration(doc, { seed: 7 });
    assert.equal(sheet.items.length, 30);
    assert.ok(sheet.items.every((s) => !("passed" in s) && s.person === null && s.cares === null), "the sheet asks both questions and shows no answer");
    assert.deepEqual(drawCalibration(doc, { seed: 7 }).sheet.items, sheet.items, "a seed repeats the draw");
    const filled = { ...sheet, items: sheet.items.map((s, i) => ({ ...s, person: i < 28 ? key.answers[i].grader : !key.answers[i].grader, cares: s.assertion !== "assertion-2" })) };
    const judgements = judgementsOf(filled, key);
    const e = calibrationEntry(judgements, { grader: "sha256:g", date: "2026-12-11" });
    assert.deepEqual([e.agreements, e.passed], [28, true]);
    assert.ok(e.not_cared.length > 0 && e.not_cared.every((x) => x.endsWith("/assertion-2")));
    assert.match(formatCalibration(e), /28 of 30 agreements: passed\nwould not care if these failed, proposed for deletion: /);
  });
});

describe("SC-49: calibrating a claude plugin eval proof clears uncalibrated on it", () => {
  it("draws with the runner, judge and grader hash, keeps the key apart, and calibrates that grader", () => {
    const dir = skillDir("release-notes");
    const result = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "plugin-eval-result.json"), "utf8"));
    const runs = { ...fromPluginEval(result, { judgeModel: "claude-haiku-5-5" }), frozen: freeze(dir) };
    const rows = EXAMPLE_1.map(([n, a, w, b]) => ({ name: n, runs: runsFor(a, w, b, COST_1) }));
    const doc = { ...runs, cases: rows };
    const entry = buildEntry({ runsDoc: doc, skillDir: dir, tier: "proof", model: "m", client: "claude-code", scope: readScope(dir), entries: [], hashes: hashesOf(dir, "proof"), baseline: "none" });
    assert.equal(entry.grader, graderHashOf(doc));
    assert.notEqual(entry.grader, graderHash("subagents"));
    assert.deepEqual(labelsOf(entry, []), ["uncalibrated", "development cases only"]);
    const draw = drawCalibration(doc, { seed: 3 });
    assert.deepEqual([draw.sheet.runner, draw.sheet.judge_model, draw.sheet.claude_version, draw.sheet.grader], [CLI, "claude-haiku-5-5", "2.1.337", entry.grader]);
    assert.ok(draw.sheet.items.every((i) => !("grader" in i) && !("passed" in i)), "the sheet holds no answer");
    assert.equal(draw.key.grader, entry.grader);
    const filled = { ...draw.sheet, items: draw.sheet.items.map((i, k) => ({ ...i, person: k < 29 ? draw.key.answers[k].grader : !draw.key.answers[k].grader, cares: true })) };
    const judgements = judgementsOf(filled, draw.key);
    const calibration = calibrationEntry(judgements, { grader: filled.grader });
    assert.equal(calibration.agreements, 29);
    assert.deepEqual(labelsOf(entry, [calibration]), ["development cases only"]);
  });
  it("refuses a key from another draw", () => {
    const draw = drawCalibration(runsDoc(EXAMPLE_1, COST_1), { seed: 1 });
    assert.throws(() => judgementsOf(draw.sheet, { ...draw.key, draw: "other" }), /another draw/);
  });
  it("writes the sheet and the key to separate files from the command, and calibrates from the sheet", () => {
    const dir = tree({ "runs.json": JSON.stringify(runsDoc(EXAMPLE_1, COST_1)) });
    const sheetPath = join(dir, "sheet.json");
    execFileSync(process.execPath, [SCRIPT, "--draw-calibration", join(dir, "runs.json"), "--out", sheetPath, "--seed", "2"]);
    const sheet = JSON.parse(readFileSync(sheetPath, "utf8"));
    const key = JSON.parse(readFileSync(join(dir, "sheet.key.json"), "utf8"));
    assert.ok(!JSON.stringify(sheet).includes('"grader":true') && !JSON.stringify(sheet).includes('"grader":false'));
    sheet.items = sheet.items.map((i, k) => ({ ...i, person: key.answers[k].grader, cares: true }));
    writeFileSync(sheetPath, JSON.stringify(sheet));
    const ledger = join(dir, "own.jsonl");
    const out = execFileSync(process.execPath, [SCRIPT, "--calibrate", sheetPath, "--ledger", ledger, "--append"], { encoding: "utf8" });
    assert.match(out, /30 of 30 agreements: passed/);
    assert.equal(JSON.parse(readFileSync(ledger, "utf8")).grader, sheet.grader);
  });
});

describe("SC-55: each proof carries its attempt number per cases hash and model", () => {
  it("counts earlier proofs on the same cases and model", () => {
    const entries = [
      { kind: "proof", cases_hash: "c1", model: "m" },
      { kind: "proof", cases_hash: "c1", model: "m" },
      { kind: "proof", cases_hash: "c1", model: "other" },
      { kind: "proof", cases_hash: "c0", model: "m" },
      { kind: "trigger", cases_hash: "c1", model: "m" },
    ];
    assert.equal(attemptOf(entries, "c1", "m"), 3);
    assert.equal(attemptOf(entries, "c2", "m"), 1, "the count resets when the cases change");
  });
});

describe("SC-56: a verdict on development cases alone is labelled so in the report and the ledger", () => {
  it("labels proofs, not held-out entries", () => {
    const dir = skillDir("release-notes");
    assert.deepEqual(entryFor(dir, EXAMPLE_1, COST_1, { model: "m" }).labels, ["development cases only"]);
  });
});

describe("SC-17 and SC-20: under 5 cases or 3 runs per configuration is smoke, never uplift", () => {
  it("labels the tier smoke and the report says it is never uplift", () => {
    const counts = countsOf(runsDoc(EXAMPLE_1.slice(0, 4), COST_1));
    assert.equal(tierOf(counts, "proof"), "smoke");
    assert.equal(tierOf(countsOf(runsDoc(EXAMPLE_1.map(([n, a, w, b]) => [n, a, w.slice(0, 1), b.slice(0, 1)]), COST_1)), "proof"), "smoke");
    assert.equal(tierOf(countsOf(runsDoc(EXAMPLE_1, COST_1)), "proof"), "proof");
    const dir = skillDir("release-notes");
    const entry = { ...entryFor(dir, EXAMPLE_1.slice(0, 4), COST_1, { model: "m" }), tier: "smoke", attempt: undefined };
    const report = formatReport(entry);
    assert.match(report, /^release-notes · smoke · m/);
    assert.match(report, /\nsmoke: 3 wins, 1 tie, 0 losses of 4 cases; never uplift \(SC-20\)/);
    assert.doesNotMatch(report, /verdict: uplift/);
  });
});

describe("SC-21: every proof run follows the freezing of the assertions and the last edit", () => {
  const dir = skillDir("release-notes");
  const hashes = hashesOf(dir, "proof");
  const doc = (extra) => runsDoc(EXAMPLE_1, COST_1, extra);
  it("refuses runs with no freeze, runs frozen before an edit, runs graded before the freeze and gap runs", () => {
    assert.match(refusal({ runsDoc: doc({}), hashes, tier: "proof", entries: [], baseline: "none" }), /no frozen hashes/);
    assert.match(refusal({ runsDoc: doc({ frozen: { ...freeze(dir), content_hash: "sha256:old" } }), hashes, tier: "proof", entries: [], baseline: "none" }), /changed after/);
    const late = doc({ frozen: { ...freeze(dir), frozen_at: "2026-12-10T12:00:00Z" } });
    late.cases[0].runs.with[0].graded_at = "2026-12-10T11:00:00Z";
    assert.match(refusal({ runsDoc: late, hashes, tier: "proof", entries: [], baseline: "none" }), /graded before the freeze/);
    assert.match(refusal({ runsDoc: doc({ frozen: freeze(dir), purpose: "gap" }), hashes, tier: "proof", entries: [], baseline: "none" }), /gap runs/);
    assert.equal(refusal({ runsDoc: doc({ frozen: freeze(dir) }), hashes, tier: "proof", entries: [], baseline: "none" }), null);
  });
});

describe("SC-21: a claude plugin eval run that started before the freeze is refused", () => {
  it("carries each run's start and compares it with frozen_at", () => {
    const dir = skillDir("release-notes");
    const hashes = hashesOf(dir, "proof");
    const result = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "plugin-eval-result.json"), "utf8"));
    const doc = fromPluginEval(result, { tokensOf: () => null });
    assert.equal(doc.cases[0].runs.with[0].started_at, result.cases[0].arms.with[0].startedAt);
    const starts = doc.cases.flatMap((c) => [...c.runs.with, ...c.runs.baseline]).map((r) => r.started_at).sort();
    const before = { ...doc, frozen: { ...freeze(dir), frozen_at: "2026-12-10T13:48:00.000Z" } };
    assert.ok(starts[0] < before.frozen.frozen_at, "the fixture's first run started before this freeze");
    assert.match(refusal({ runsDoc: before, hashes, tier: "proof", entries: [], baseline: "none" }), /started before the freeze/);
    const after = { ...doc, frozen: { ...freeze(dir), frozen_at: "2026-12-10T13:00:00.000Z" } };
    assert.equal(refusal({ runsDoc: after, hashes, tier: "proof", entries: [], baseline: "none" }), null);
  });
});

describe("partial results are no proof", () => {
  it("refuses a claude plugin eval result that stopped early, or ran without its judge graders", () => {
    const dir = skillDir("release-notes");
    const hashes = hashesOf(dir, "proof");
    const result = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "plugin-eval-result.json"), "utf8"));
    const frozen = { ...freeze(dir), frozen_at: "2026-12-10T13:00:00.000Z" };
    const ok = { ...fromPluginEval(result, { tokensOf: () => null }), frozen };
    assert.equal(refusal({ runsDoc: ok, hashes, tier: "proof", entries: [], baseline: "none" }), null);
    const stopped = { ...fromPluginEval({ ...result, partial: true, partialReason: "cost_ceiling" }, { tokensOf: () => null }), frozen };
    assert.match(refusal({ runsDoc: stopped, hashes, tier: "proof", entries: [], baseline: "none" }), /stopped early \(cost_ceiling\)/);
    result.cases[0].arms.with[0].skippedPaidGraders = true;
    const skipped = { ...fromPluginEval(result, { tokensOf: () => null }), frozen };
    assert.match(refusal({ runsDoc: skipped, hashes, tier: "proof", entries: [], baseline: "none" }), /judge graders were skipped/);
  });
});

describe("SC-18: a new skill is compared against no skill, a changed one against its previous version", () => {
  it("refuses the wrong baseline", () => {
    const dir = skillDir("release-notes");
    const hashes = hashesOf(dir, "proof");
    const d = runsDoc(EXAMPLE_1, COST_1, { frozen: freeze(dir) });
    const earlier = [{ kind: "proof", content_hash: "sha256:earlier" }];
    assert.match(refusal({ runsDoc: d, hashes, tier: "proof", entries: earlier, baseline: "none" }), /previous version/);
    assert.match(refusal({ runsDoc: d, hashes, tier: "proof", entries: [], baseline: "previous" }), /against no skill/);
    assert.equal(refusal({ runsDoc: d, hashes, tier: "proof", entries: earlier, baseline: "previous" }), null);
    assert.equal(refusal({ runsDoc: d, hashes, tier: "proof", entries: [], baseline: "previous", replaces: true }), null, "a skill that replaces another is compared against it");
  });
});

describe("SC-18: the previous version is the baseline only until the current content has a proof", () => {
  it("accepts a rerun of an unchanged, proved v2 on a new model against no skill", () => {
    const dir = skillDir("release-notes");
    const hashes = hashesOf(dir, "proof");
    const d = runsDoc(EXAMPLE_1, COST_1, { frozen: freeze(dir) });
    const v1 = { kind: "proof", content_hash: "sha256:v1", model: "model-a", baseline: "none" };
    const v2 = { kind: "proof", content_hash: hashes.content, model: "model-a", baseline: "previous" };
    assert.match(refusal({ runsDoc: d, hashes, tier: "proof", entries: [v1], baseline: "none" }), /previous version/, "v2 before its first proof");
    assert.equal(refusal({ runsDoc: d, hashes, tier: "proof", entries: [v1, v2], baseline: "none" }), null, "v2 on a new model, against no skill");
    assert.equal(refusal({ runsDoc: d, hashes, tier: "release", entries: [v1, v2], baseline: "none" }), null);
  });
  it("passes the tools scope.json names to every --rerun", () => {
    const dir = skillDir("release-notes", { tools: ["Write", "Bash(node *)"], targets: { models: [] } });
    const out = execFileSync(process.execPath, [SCRIPT, dir, "--rerun", "--dry-run", "--model", "m", "--max-cost-usd", "3"], { encoding: "utf8" });
    assert.match(out, /--allow-tools Write Bash\(node \*\)/);
  });
  it("shows --scaffold in a dry run when a case names a scaffold_script, and only then", () => {
    const dir = skillDir("release-notes");
    const dryRun = () => execFileSync(process.execPath, [SCRIPT, dir, "--rerun", "--dry-run", "--model", "m", "--max-cost-usd", "3"], { encoding: "utf8" });
    assert.doesNotMatch(dryRun(), /--scaffold/);
    writeFileSync(join(dir, "evals", "case", "case.yaml"), 'schema_version: "1.1"\nname: case\ncontext:\n  scaffold_script: scaffold.sh\n');
    assert.match(dryRun(), /would run: claude plugin eval .* --scaffold$/m);
  });
  it("lets --rerun take --tier release, for a target model only", () => {
    const scoped = skillDir("pdf-forms", { targets: { models: ["model-b"] } });
    const out = execFileSync(process.execPath, [SCRIPT, scoped, "--rerun", "--tier", "release", "--model", "model-b", "--dry-run", "--max-cost-usd", "3"], { encoding: "utf8" });
    assert.match(out, /then append the release proof on model-b/);
    assert.match(out, /one command for CI: node .* --rerun --tier release --model model-b --max-cost-usd 3/);
    const r = spawnSync(process.execPath, [SCRIPT, skillDir("release-notes"), "--rerun", "--tier", "release", "--model", "m", "--dry-run", "--max-cost-usd", "3"], { encoding: "utf8" });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /no target models has no release tier/);
  });
});

describe("SC-45: --rerun refuses a missing --model before it runs anything", () => {
  /** Runs --rerun on a fresh skill with its own empty TMPDIR; returns the result, the workspace path and the temp folder. */
  function rerunWith(args) {
    const dir = skillDir("release-notes");
    const tmp = tree({});
    const r = spawnSync(process.execPath, [SCRIPT, dir, "--rerun", ...args], { encoding: "utf8", env: { ...process.env, TMPDIR: tmp } });
    return { r, workspace: join(dir, "..", "release-notes-workspace"), tmp };
  }
  const nothingCreated = ({ workspace, tmp }) => {
    assert.ok(!existsSync(workspace), "no iteration folder");
    assert.deepEqual(readdirSync(tmp), [], "no temporary plugin");
  };
  for (const dryRun of [[], ["--dry-run"]]) {
    it(`without --model${dryRun.length ? ", even on --dry-run" : ""}: exit 2, naming --model, nothing created`, () => {
      const out = rerunWith(["--max-cost-usd", "3", ...dryRun]);
      assert.equal(out.r.status, 2);
      assert.match(out.r.stderr, /--rerun needs --model <model>/);
      assert.match(out.r.stderr, /aggregate-benchmark\.mjs <skill-dir> --rerun --model <model> --max-cost-usd <usd>/);
      nothingCreated(out);
    });
  }
  for (const [label, args] of [["missing", []], ["abc", ["--max-cost-usd", "abc"]], ["0", ["--max-cost-usd", "0"]], ["-1", ["--max-cost-usd=-1"]]]) {
    it(`with --max-cost-usd ${label}: exit 2, naming --max-cost-usd, nothing created`, () => {
      const out = rerunWith(["--model", "m", ...args]);
      assert.equal(out.r.status, 2);
      assert.match(out.r.stderr, /--rerun needs --max-cost-usd <usd>, a number above 0/);
      nothingCreated(out);
    });
  }
  it("checks the flags before the tier", () => {
    const out = rerunWith(["--tier", "release"]);
    assert.equal(out.r.status, 2);
    assert.match(out.r.stderr, /--model/);
  });
  it("always puts --model in the CI command", () => {
    assert.deepEqual(rerunCommand("s", { model: "m", maxCostUsd: 5 }).slice(1), ["s", "--rerun", "--model", "m", "--max-cost-usd", "5"]);
  });
});

describe("SC-50: the stability check resamples 9 runs per configuration into every 3-run and 5-run proof", () => {
  it("counts every choice and recommends from the share that differs", () => {
    assert.equal(combinations(9, 3).length, 84);
    assert.equal(combinations(9, 5).length, 126);
    const steady = Object.fromEntries(EXAMPLE_1.map(([n, a]) => [n, { a, r: 9, W: 0, B: 0, with: Array(9).fill(a), baseline: Array(9).fill(n === "single-pr" ? a : 1), assertions: {} }]));
    const s = stabilityOf(steady);
    assert.deepEqual([s.three.samples, s.five.samples, s.three.modal, s.three.differing, s.recommendation], [84 * 84, 126 * 126, "uplift shown", 0, "proofs keep 3 runs"]);
    const shaky = { x: { a: 4, r: 9, W: 0, B: 0, with: [4, 4, 4, 1, 1, 1, 4, 1, 4], baseline: [2, 2, 2, 2, 2, 2, 2, 2, 2], assertions: {} } };
    assert.notEqual(stabilityOf(shaky).recommendation, "proofs keep 3 runs");
  });
});

describe("SC-47 and SC-8: a skill without targets has no release tier, and only the user names targets", () => {
  it("refuses a release for a general-purpose skill and leaves scope.json alone", () => {
    const dir = skillDir("release-notes");
    const runs = join(dir, "..", "runs.json");
    writeFileSync(runs, JSON.stringify(runsDoc(EXAMPLE_1, COST_1, { frozen: freeze(dir), model: "m" })));
    const r = spawnSync(process.execPath, [SCRIPT, dir, "--runs", runs, "--tier", "release"], { encoding: "utf8" });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /no target models has no release tier/);
    const scoped = skillDir("pdf-forms", { targets: { models: ["model-a"] } });
    const before = readFileSync(join(scoped, "evals", "scope.json"), "utf8");
    const runs2 = join(scoped, "..", "runs.json");
    writeFileSync(runs2, JSON.stringify(runsDoc(EXAMPLE_3, COST_3, { frozen: freeze(scoped), model: "model-z" })));
    assert.match(spawnSync(process.execPath, [SCRIPT, scoped, "--runs", runs2, "--tier", "release"], { encoding: "utf8" }).stderr, /not a target model/);
    assert.equal(readFileSync(join(scoped, "evals", "scope.json"), "utf8"), before);
  });
});

describe("SC-31: every proof appends one entry to evals/ledger.jsonl", () => {
  it("appends with --append, and prints the report", () => {
    const dir = skillDir("release-notes");
    const runs = join(dir, "..", "runs.json");
    writeFileSync(runs, JSON.stringify(runsDoc(EXAMPLE_1, COST_1, { frozen: freeze(dir), model: "claude-sonnet-5-5" })));
    const out = execFileSync(process.execPath, [SCRIPT, dir, "--runs", runs, "--append"], { encoding: "utf8" });
    assert.match(out, /^release-notes · proof · claude-sonnet-5-5 · baseline: none · attempt 1\nverdict: uplift shown/);
    const { entries } = readLedger(dir);
    assert.equal(entries.length, 1);
    assert.equal(entries[0].attempt, 1);
    execFileSync(process.execPath, [SCRIPT, dir, "--runs", runs, "--append"], { encoding: "utf8" });
    assert.equal(readLedger(dir).entries[1].attempt, 2);
  });
  it("answers --help and refuses a call without runs", () => {
    assert.match(execFileSync(process.execPath, [SCRIPT, "--help"], { encoding: "utf8" }), /usage: aggregate-benchmark\.mjs/);
    assert.equal(spawnSync(process.execPath, [SCRIPT, skillDir("x")]).status, 2);
  });
  it("prints the one rerun command any CI can run, without running it", () => {
    const out = execFileSync(process.execPath, [SCRIPT, skillDir("release-notes"), "--rerun", "--dry-run", "--model", "claude-sonnet-5-5", "--max-cost-usd", "20"], { encoding: "utf8" });
    assert.match(out, /would run: claude plugin eval .* --runs 3 --max-cost-usd 20/);
    assert.match(out, /one command for CI: node .*aggregate-benchmark\.mjs .* --rerun --model claude-sonnet-5-5 --max-cost-usd 20$/m);
  });
});

describe("the runner's documents", () => {
  it("reads claude plugin eval's scored graders as assertions, and its Skill indicator apart", () => {
    const result = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "plugin-eval-result.json"), "utf8"));
    const doc = fromPluginEval(result, { tokensOf: () => 1000 });
    const c = doc.cases.find((x) => x.name === "indirect-sessions");
    assert.deepEqual(c.runs.with[0].passes, { "is-a-design": true, "names-alternatives": true });
    assert.deepEqual(c.runs.with[0].indicators, { "skill-fired": true });
    assert.deepEqual(c.runs.baseline[0].passes, { "is-a-design": true, "names-alternatives": false });
    assert.equal(doc.claude_version, "2.1.337");
  });
  it("reads a skill-creator workspace iteration", () => {
    const ws = tree({
      "iteration-1/eval-0-groups/eval_metadata.json": '{"eval_id":0,"eval_name":"groups"}',
      "iteration-1/eval-0-groups/with_skill/run-1/grading.json": '{"expectations":[{"text":"has headings","passed":true}]}',
      "iteration-1/eval-0-groups/with_skill/run-1/timing.json": '{"total_tokens":100,"total_duration_seconds":2}',
      "iteration-1/eval-0-groups/without_skill/run-1/grading.json": '{"expectations":[{"text":"has headings","passed":false}]}',
    });
    const doc = fromWorkspace(join(ws, "iteration-1"));
    assert.deepEqual(doc.cases.map((c) => [c.name, c.runs.with[0].passes, c.runs.with[0].tokens, c.runs.baseline[0].passes]), [["groups", { "has headings": true }, 100, { "has headings": false }]]);
  });
});
