// Tests for trigger-eval.mjs, on recorded traces and claude plugin eval
// result documents. claude is never run. Run from the repository root with:
// node --test

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { tree } from "./fixtures/tree.mjs";
import { contentHash, hashOf, neighbourHash, neighboursOf } from "./skill.mjs";
import {
  best,
  controlOutcome,
  firstActionPattern,
  metricsOf,
  readQueries,
  runsOfCase,
  skillInTrace,
  split,
  TIMEOUT_SECONDS,
  triggerCase,
  triggered,
  triggerEval,
  usageOf,
  withDescription,
} from "./trigger-eval.mjs";

const SCRIPT = join(import.meta.dirname, "trigger-eval.mjs");
const fixture = (f) => join(import.meta.dirname, "fixtures", f);
const DESCRIPTION = "Use when the user asks for release notes, a changelog, what shipped or notes for a version tag. Not for commit messages or pull request descriptions.";

/** A skill folder beside 12 neighbours, with its queries. */
function release(queries, scope = { targets: { models: [], clients: ["claude-code", "claude.ai"] } }) {
  const files = {
    "release-notes/SKILL.md": `---\nname: release-notes\ndescription: "${DESCRIPTION}"\n---\n\n# Release notes\n`,
    "release-notes/evals/scope.json": JSON.stringify(scope),
    "release-notes/evals/triggers.json": JSON.stringify(queries),
  };
  for (let i = 1; i <= 12; i++) files[`neighbour-${i}/SKILL.md`] = `---\nname: neighbour-${i}\ndescription: Use when ${i}.\n---\n`;
  return join(tree(files), "release-notes");
}

/** A claude plugin eval result for the cases in a plugin, each run's graders from `outcome(case, run)`. */
function fakeRun(outcome, calls = []) {
  return (pluginDir, runs) => {
    const cases = readdirSync(join(pluginDir, "evals"));
    calls.push({ pluginDir, cases, runs, description: readFileSync(join(pluginDir, "skills", "release-notes", "SKILL.md"), "utf8").match(/^description: (.*)$/m)[1] });
    return {
      schemaVersion: 1,
      costUsd: 0,
      cases: cases.map((name) => ({
        name,
        arms: {
          with: Array.from({ length: runs }, (_, i) => {
            const [fired, first, error = null] = outcome(name, i, calls.at(-1));
            return { error, graders: [{ name: "skill-fired", passed: fired, scored: true }, { name: "first-action", passed: first, scored: true }] };
          }),
        },
      })),
    };
  };
}

// Worked example 2: 10 positive and 10 near-miss queries.
const EXAMPLE_2 = {
  control: "Use the release-notes skill to write notes for v2.3",
  queries: [
    ...Array.from({ length: 10 }, (_, i) => ({ id: `p${i + 1}`, query: i === 0 ? "can you write up what shipped in 2.3? the merged PRs are on main" : `positive ${i + 1}`, should_trigger: true })),
    ...Array.from({ length: 10 }, (_, i) => ({ id: `n${i + 1}`, query: `near miss ${i + 1}`, should_trigger: false })),
  ],
};
// [fired, first] per run: p1 to p4 fire in 2 or more of 3 runs, 4 of the 30 positive runs have the skill first.
const PLAN_2 = {
  control: [[true, true], [true, true], [true, false]],
  p1: [[true, false], [true, false], [false, false]], // Bash, Read, then the skill: triggered, not first
  p2: [[true, true], [true, true], [true, false]],
  p3: [[true, true], [true, false], [false, false]],
  p4: [[true, true], [false, false], [true, false]],
  p5: [[true, false], [false, false], [false, false]],
};
const outcome2 = (name, i) => (PLAN_2[name] ?? [[false, false], [false, false], [false, false]])[i];

describe("worked example 2: a description falls short and writing-skills recommends routing", () => {
  it("prints the design's report after 63 runs", () => {
    const dir = release(EXAMPLE_2);
    const calls = [];
    const out = triggerEval({ skillDir: dir, queriesPath: join(dir, "evals", "triggers.json"), run: fakeRun(outcome2, calls), clients: ["claude-code", "claude.ai"] });
    assert.equal(
      out.report,
      `positive control: 3/3
queries: 20 (10 positive, 10 near-miss), 3 runs each, no rewrites
precision 1.00, recall 0.40, first action 0.13 (4/30 runs)
recall below 0.6: recommending routing; rewriting only on request
clients: claude-code measured; claude.ai unmeasured`,
    );
    assert.equal(calls.reduce((s, c) => s + c.cases.length * c.runs, 0), 63);
    assert.equal(out.entry.runs, 63);
    assert.equal(out.entry.routing, true);
  });
});

describe("SC-25: a run counts as triggered if the skill is invoked at any point before it ends", () => {
  it("counts a Skill call after Bash and Read in a recorded trace, as not the first action", () => {
    const trace = readFileSync(fixture("trace-bash-read-skill.jsonl"), "utf8");
    assert.deepEqual(skillInTrace(trace, "design-docs"), { called: true, first: false });
    assert.deepEqual(skillInTrace(readFileSync(fixture("trace-skill-first.jsonl"), "utf8"), "design-docs"), { called: true, first: true });
    assert.deepEqual(skillInTrace(trace, "plan-work"), { called: false, first: false });
  });
  it("reads it from the trace when a result has no grader for it", () => {
    const c = { arms: { with: [{ graders: [], tracePath: fixture("trace-bash-read-skill.jsonl") }] } };
    assert.deepEqual(runsOfCase(c, "design-docs"), [{ triggered: true, first: false, error: null }]);
  });
  it("first-action's regex agrees with the trace, raw or JSON-escaped", () => {
    const re = new RegExp(firstActionPattern("design-docs"));
    for (const [f, first] of [["trace-bash-read-skill.jsonl", false], ["trace-skill-first.jsonl", true]]) {
      const text = readFileSync(fixture(f), "utf8");
      assert.equal(re.test(text), first, f);
      assert.equal(re.test(JSON.stringify(text).slice(1, -1)), first, `${f}, escaped`);
    }
  });
});

describe("SC-26: the first-action rate is reported per run, apart from recall", () => {
  it("counts first actions over positive runs", () => {
    const m = metricsOf([
      { should_trigger: true, triggered: true, triggers: 3, firsts: 1, runs: 3 },
      { should_trigger: true, triggered: false, triggers: 0, firsts: 0, runs: 3 },
    ]);
    assert.deepEqual([m.recall, m.first_action], [0.5, [1, 6]]);
  });
});

describe("SC-40: a query counts as triggered when 2 of its 3 runs trigger", () => {
  it("2 of 3 triggers, 1 of 3 doesn't", () => {
    assert.equal(triggered(2, 3), true);
    assert.equal(triggered(1, 3), false);
    assert.equal(triggered(3, 3), true);
    assert.equal(triggered(0, 0), false);
  });
});

describe("SC-28: the positive control runs three times first, and no scores are reported unless all three trigger", () => {
  it("says the harness cannot detect the skill at 0 of 3", () => {
    assert.equal(controlOutcome(0).message, "positive control: 0/3: harness cannot detect this skill; no scores");
  });
  it("says explicit invocation is flaky at 1 or 2 of 3", () => {
    for (const n of [1, 2]) {
      const o = controlOutcome(n);
      assert.equal(o.ok, false);
      assert.equal(o.message, `positive control: ${n}/3: harness detects this skill, but explicit invocation is flaky; no scores (check the cap, the model or the control prompt)`);
    }
  });
  it("stops before any query runs, with no entry", () => {
    const dir = release(EXAMPLE_2);
    const calls = [];
    const out = triggerEval({ skillDir: dir, queriesPath: join(dir, "evals", "triggers.json"), run: fakeRun((name, i) => [name === "control" && i === 0, false], calls) });
    assert.equal(out.report, "positive control: 1/3: harness detects this skill, but explicit invocation is flaky; no scores (check the cap, the model or the control prompt)");
    assert.equal(out.entry, null);
    assert.deepEqual(calls.map((c) => c.cases), [["control"]]);
  });
});

describe("SC-43: a trigger run ends at its cap", () => {
  it("caps each case at 6 turns and 120 seconds, and a run that hits the cap without the skill is a miss", () => {
    const files = triggerCase("release-notes", "what shipped?");
    assert.match(files["prompt.md"], /^---\nmax_turns: 6\ntimeout_seconds: 120\nallowed_tools: \[Read, Glob, Grep, Skill\]\n---\n\nwhat shipped\?\n$/);
    assert.equal(TIMEOUT_SECONDS, 120);
    const c = { arms: { with: [{ error: "timed out after 120s", graders: [{ name: "skill-fired", passed: false }, { name: "first-action", passed: false }] }] } };
    assert.deepEqual(runsOfCase(c), [{ triggered: false, first: false, error: "timed out after 120s" }]);
  });
});

describe("SC-24 and SC-27: the skill is installed as a skill, beside its neighbouring skills", () => {
  it("builds each run's plugin with the skill and its 12 neighbours under skills/, and no commands", () => {
    const dir = release(EXAMPLE_2);
    const calls = [];
    triggerEval({ skillDir: dir, queriesPath: join(dir, "evals", "triggers.json"), run: fakeRun(outcome2, calls) });
    const skills = readdirSync(join(calls[0].pluginDir, "skills")).sort();
    assert.equal(skills.length, 13);
    assert.ok(skills.includes("release-notes"));
    assert.ok(!existsSync(join(calls[0].pluginDir, "commands")));
    assert.match(readFileSync(join(calls[1].pluginDir, "evals", "p1", "graders", "skill-fired.md"), "utf8"), /tool: Skill\ninput_match: '"skill"\\s\*:\\s\*"\(\?:\[\\w-\]\+:\)\?release-notes"'/);
  });
});

describe("SC-30: below the plateau, writing-skills recommends routing", () => {
  it("recommends routing under 0.6 recall and not at it", () => {
    const dir = release(EXAMPLE_2);
    const all = (name) => [true, true];
    const high = triggerEval({ skillDir: dir, queriesPath: join(dir, "evals", "triggers.json"), run: fakeRun((name, i) => (name.startsWith("n") ? [false, false] : all(name))) });
    assert.match(high.report, /recall at or above 0\.6: no routing needed/);
    assert.equal(high.entry.routing, false);
  });
});

describe("SC-31, SC-32 and SC-53: a trigger eval appends one entry, with the neighbour hash and no query text", () => {
  it("records counts per query id and the neighbours' hash", () => {
    const dir = release(EXAMPLE_2);
    const { entry } = triggerEval({ skillDir: dir, queriesPath: join(dir, "evals", "triggers.json"), run: fakeRun(outcome2) });
    assert.equal(entry.kind, "trigger");
    assert.equal(entry.neighbour_hash, neighbourHash(neighboursOf(dir)));
    assert.equal(entry.neighbours, 12);
    assert.deepEqual(entry.queries.p1, [1, 2, 0, 3]);
    assert.deepEqual(entry.control, [3, 3]);
    assert.ok(!JSON.stringify(entry).includes("what shipped"), "no query text in the ledger");
  });
});

describe("SC-41, SC-42 and SC-29: rewrites only on request, at most two, the higher validation accuracy, confirmed on fresh queries", () => {
  const fresh = [...Array.from({ length: 6 }, (_, i) => ({ id: `fp${i + 1}`, query: `fresh positive ${i + 1}`, should_trigger: true })), ...Array.from({ length: 4 }, (_, i) => ({ id: `fn${i + 1}`, query: `fresh near miss ${i + 1}`, should_trigger: false }))];
  it("never calls the improver unless asked", () => {
    const dir = release(EXAMPLE_2);
    let called = 0;
    triggerEval({ skillDir: dir, queriesPath: join(dir, "evals", "triggers.json"), run: fakeRun(outcome2), improve: () => ((called += 1), { description: "x" }) });
    assert.equal(called, 0);
  });
  it("tries two rewrites, keeps the better on validation, and puts the fresh queries' result on record", () => {
    const dir = release({ ...EXAMPLE_2, fresh });
    const calls = [];
    let n = 0;
    const improve = () => ({ description: `Use when release notes are wanted, rewrite ${(n += 1)}.` });
    // The first rewrite fires on every positive and no near miss; the second on nothing.
    const outcome = (name, i, call) => {
      if (call.description.includes("rewrite 1")) return [!name.startsWith("n") && !name.startsWith("fn"), true];
      if (call.description.includes("rewrite 2")) return [false, false];
      return outcome2(name, i);
    };
    const out = triggerEval({ skillDir: dir, queriesPath: join(dir, "evals", "triggers.json"), run: fakeRun(outcome, calls), rewrite: true, improve });
    assert.equal(out.rewrites, 2);
    assert.equal(n, 2, "at most two rewrites");
    assert.deepEqual(calls.at(-1).cases.sort(), fresh.map((q) => q.id).sort(), "the result on record comes from fresh queries");
    assert.match(out.report, /queries: 10 \(6 positive, 4 near-miss\), 3 runs each, 2 rewrites\nprecision 1\.00, recall 1\.00/);
    assert.match(out.report, /on record: rewrite 1, validation accuracy 1\.00 against 0\.\d\d, scored on 10 fresh queries/);
    assert.match(out.proposal, /^--- a\/release-notes\/SKILL\.md\n\+\+\+ b\/release-notes\/SKILL\.md\n@@ frontmatter @@\n-description: .*\n\+description: "Use when release notes are wanted, rewrite 1\."\n$/);
    assert.match(readFileSync(join(dir, "SKILL.md"), "utf8"), /Not for commit messages/, "SKILL.md is never edited");
    // The entry describes the skill as it will be once the diff is accepted, so it matches only then.
    const chosen = "Use when release notes are wanted, rewrite 1.";
    assert.equal(out.entry.description_hash, hashOf(chosen));
    assert.notEqual(out.entry.content_hash, contentHash(dir));
    writeFileSync(join(dir, "SKILL.md"), withDescription(readFileSync(join(dir, "SKILL.md"), "utf8"), chosen));
    assert.equal(contentHash(dir), out.entry.content_hash, "applying the diff gives the recorded content hash");
  });
  it("refuses a rewrite without 6 positive and 4 near-miss fresh queries", () => {
    const dir = release({ ...EXAMPLE_2, fresh: fresh.slice(0, 7) });
    assert.throws(() => triggerEval({ skillDir: dir, queriesPath: join(dir, "evals", "triggers.json"), run: fakeRun(outcome2), rewrite: true, improve: () => ({ description: "x" }) }), /at least 6 positive and 4 near-miss fresh queries/);
  });
  it("keeps the earlier description on a tie", () => {
    const a = { description: "a", validation: 0.5 };
    const b = { description: "b", validation: 0.5 };
    assert.equal(best([a, b]), a);
    assert.equal(best([a, { description: "c", validation: 0.6 }]).description, "c");
  });
  it("splits 60/40, both kinds in each part", () => {
    const { train, validation } = split(EXAMPLE_2.queries);
    assert.deepEqual([train.length, validation.length], [12, 8]);
    assert.equal(validation.filter((q) => q.should_trigger).length, 4);
  });
});

describe("withDescription", () => {
  it("replaces a plain, quoted or folded description, and nothing else", () => {
    const folded = "---\nname: x\ndescription: >\n  Old,\n  folded.\nlicense: MIT\n---\n\nBody with description: in it\n";
    assert.equal(withDescription(folded, "Use when new."), '---\nname: x\ndescription: "Use when new."\nlicense: MIT\n---\n\nBody with description: in it\n');
    assert.equal(withDescription('---\nname: x\ndescription: "Old."\n---\n', "Use when new."), '---\nname: x\ndescription: "Use when new."\n---\n');
  });
});

describe("usageOf", () => {
  it("reads each run's seconds and cost from a claude plugin eval result", () => {
    const result = JSON.parse(readFileSync(fixture("plugin-eval-result.json"), "utf8"));
    const usage = usageOf(result);
    assert.equal(usage.length, 5);
    assert.ok(usage.every((u) => typeof u.seconds === "number" && u.cost_usd > 0));
    assert.ok(usage.every((u) => u.tokens === null), "the fixture's traces are gone");
    result.cases[0].arms.with[0].tracePath = fixture("trace-skill-first.jsonl");
    assert.equal(usageOf(result)[0].tokens, 8 + 13926 + 35972 + 4022, "a kept trace gives the run's tokens");
  });
});

describe("SC-44: trigger-eval refuses a missing --model", () => {
  for (const dryRun of [[], ["--dry-run"]]) {
    it(`exits 2 naming --model${dryRun.length ? " on --dry-run too" : ""}, before any plugin is built or claude is called`, () => {
      const dir = release(EXAMPLE_2);
      const tmp = tree({});
      const r = spawnSync(process.execPath, [SCRIPT, dir, "--max-cost-usd", "1", ...dryRun], { encoding: "utf8", env: { ...process.env, TMPDIR: tmp } });
      assert.equal(r.status, 2);
      assert.match(r.stderr, /trigger-eval: needs --model <model>/);
      assert.deepEqual(readdirSync(tmp), [], "no temporary plugin left behind");
      assert.ok(!existsSync(join(dir, "..", "release-notes-workspace")), "no iteration folder");
      assert.ok(!readFileSync(join(dir, "evals", "triggers.json"), "utf8").includes("model"), "nothing written");
    });
  }
});

describe("the command", () => {
  it("answers --help, and needs --max-cost-usd", () => {
    assert.match(execFileSync(process.execPath, [SCRIPT, "--help"], { encoding: "utf8" }), /usage: trigger-eval\.mjs/);
    assert.equal(spawnSync(process.execPath, [SCRIPT, release(EXAMPLE_2)]).status, 2);
  });
  it("refuses a skill the user invokes: it has no trigger eval", () => {
    const dir = release(EXAMPLE_2, { invocation: "user" });
    const r = spawnSync(process.execPath, [SCRIPT, dir, "--model", "m", "--max-cost-usd", "1"], { encoding: "utf8" });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /has no trigger eval/);
  });
  it("builds the plugin and counts the runs with --dry-run", () => {
    const out = execFileSync(process.execPath, [SCRIPT, release(EXAMPLE_2), "--model", "m", "--max-cost-usd", "1", "--dry-run"], { encoding: "utf8" });
    assert.match(out, /plugin with release-notes and 12 neighbours/);
    assert.match(out, /3 control runs and 60 query runs/);
  });
  it("reads ids and a default control from the queries file", () => {
    const dir = release({ queries: [{ query: "Write release notes for v2", should_trigger: true }] });
    writeFileSync(join(dir, "evals", "triggers.json"), JSON.stringify({ queries: [{ query: "Write release notes for v2", should_trigger: true }] }));
    const q = readQueries(join(dir, "evals", "triggers.json"), "release-notes");
    assert.equal(q.control, "Use the release-notes skill to write release notes for v2");
    assert.equal(q.queries[0].id, "q01");
  });
});
