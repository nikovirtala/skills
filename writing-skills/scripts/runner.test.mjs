// Tests for runner.mjs. The claude CLI is replaced; nothing here runs a
// model. Run from the repository root with: node --test

import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { tree } from "./fixtures/tree.mjs";
import { buildPlugin, casesFolder, casesNeedScaffold, CLI, detectRunner, freeze, fromPluginEval, nextIteration, pluginEvalArgs, preserveRuns, readRuns, runPluginEval, SUBAGENTS, traceFirstTool, traceTokens } from "./runner.mjs";

const SKILL = "---\nname: demo\ndescription: Use when testing.\n---\n";

describe("detectRunner", () => {
  it("picks claude plugin eval where it answers, subagents elsewhere", () => {
    assert.equal(detectRunner(() => ({ status: 0 })), CLI);
    assert.equal(detectRunner(() => ({ status: 1 })), SUBAGENTS);
    assert.equal(detectRunner(() => ({ error: new Error("ENOENT") })), SUBAGENTS);
  });
});

describe("pluginEvalArgs", () => {
  it("refuses a live call without a cost ceiling", () => {
    assert.throws(() => pluginEvalArgs({ pluginDir: "p", runs: 3, json: "r.json" }), /--max-cost-usd/);
  });
  it("keeps the report local, trusts the temporary plugin and passes the run count and models", () => {
    const args = pluginEvalArgs({ pluginDir: "p", runs: 3, ablation: "none", model: "m", judgeModel: "j", maxCostUsd: 5, json: "r.json", caseGlob: "control" });
    assert.deepEqual(args, ["plugin", "eval", "p", "--trust-plugin", "--no-publish", "--runs", "3", "--ablation", "none", "--max-cost-usd", "5", "-j", "4", "--model", "m", "--judge-model", "j", "--case", "control", "--json", "r.json"]);
  });
});

describe("keeping outputs on the claude plugin eval path", () => {
  it("passes --keep-temp and --output-dir, and writes the result into the iteration folder", () => {
    const args = pluginEvalArgs({ pluginDir: "p", runs: 3, maxCostUsd: 5, json: "w/iteration-1/result.json", keepTemp: true, outputDir: "w/iteration-1" });
    assert.deepEqual(args.slice(args.indexOf("--keep-temp")), ["--keep-temp", "--output-dir", "w/iteration-1", "--json", "w/iteration-1/result.json"]);
    let seen;
    const json = join(tree({ x: "" }), "out", "iteration-1");
    runPluginEval({ pluginDir: "p", runs: 1, maxCostUsd: 1, keepTemp: true, outputDir: json }, (cmd, a) => {
      seen = a;
      writeFileSync(a[a.indexOf("--json") + 1], '{"schemaVersion":1,"cases":[]}');
      return { status: 0 };
    });
    assert.equal(seen[seen.indexOf("--json") + 1], join(json, "result.json"));
  });
  it("grants the skill's tools with --allow-tools, before --json", () => {
    const args = pluginEvalArgs({ pluginDir: "p", runs: 3, maxCostUsd: 5, json: "r.json", allowTools: ["Write", "Edit", "Bash(node *)"] });
    assert.deepEqual(args.slice(args.indexOf("--allow-tools"), args.indexOf("--json")), ["--allow-tools", "Write", "Edit", "Bash(node *)"]);
    assert.ok(!pluginEvalArgs({ pluginDir: "p", runs: 3, maxCostUsd: 5, json: "r.json" }).includes("--allow-tools"));
  });
  it("passes --scaffold when a case names a scaffold_script, and only then", () => {
    const withScript = tree({ "evals/c/case.yaml": 'schema_version: "1.1"\nname: c\ncontext:\n  scaffold_script: scaffold.sh\n' });
    const without = tree({ "evals/c/case.yaml": 'schema_version: "1.1"\nname: c\ncontext:\n  add_dirs: [files]\n' });
    assert.equal(casesNeedScaffold(withScript), true);
    assert.equal(casesNeedScaffold(without), false);
    assert.equal(casesNeedScaffold(tree({ x: "" })), false);
    const argsFor = (pluginDir) => {
      let seen;
      const json = join(tree({ x: "" }), "r.json");
      runPluginEval({ pluginDir, runs: 1, maxCostUsd: 1, json }, (cmd, a) => {
        seen = a;
        writeFileSync(json, '{"schemaVersion":1,"cases":[]}');
        return { status: 0 };
      });
      return seen;
    };
    assert.ok(argsFor(withScript).includes("--scaffold"));
    assert.ok(!argsFor(without).includes("--scaffold"));
  });
  it("numbers iterations in <skill>-workspace beside the skill", () => {
    const root = tree({ "demo/SKILL.md": SKILL, "demo-workspace/iteration-1/x": "", "demo-workspace/iteration-4/x": "" });
    assert.equal(nextIteration(join(root, "demo")), join(root, "demo-workspace", "iteration-5"));
    assert.ok(existsSync(join(root, "demo-workspace", "iteration-5")));
  });
  it("reads tokens from a kept trace", () => {
    const result = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "plugin-eval-result.json"), "utf8"));
    result.cases[0].arms.with[0].tracePath = join(import.meta.dirname, "fixtures", "trace-skill-first.jsonl");
    assert.equal(fromPluginEval(result).cases[0].runs.with[0].tokens, 8 + 13926 + 35972 + 4022);
  });
});

describe("preserveRuns: outputs outlive the temp folder", () => {
  const TRACE = '{"type":"result","result":"done","usage":{"input_tokens":1,"cache_creation_input_tokens":2,"cache_read_input_tokens":3,"output_tokens":4}}\n';
  it("copies each run's trace and sealed/home/cwd into <iteration>/runs/<case>/<arm>-<n>/, keeping the seal, and points the result there", () => {
    const tmp = tree({ "e-1/out/trace.jsonl": TRACE, "e-1/sealed/home/cwd/notes.md": "# Notes", "e-1/sealed/home/.aws/credentials": "secret", "e-2/out/trace.jsonl": TRACE });
    chmodSync(join(tmp, "e-1", "sealed"), 0o000);
    chmodSync(join(tmp, "e-1"), 0o500);
    const iteration = join(tree({}), "iteration-1");
    const result = {
      schemaVersion: 1,
      cases: [{ name: "groups", arms: { with: [{ tracePath: join(tmp, "e-1", "out", "trace.jsonl"), graders: [] }], without: [{ tracePath: join(tmp, "e-2", "out", "trace.jsonl"), graders: [] }] } }],
    };
    try {
      const kept = preserveRuns(result, iteration);
      const dest = join(iteration, "runs", "groups", "with-1");
      assert.equal(kept.cases[0].arms.with[0].tracePath, join(dest, "out", "trace.jsonl"));
      assert.equal(kept.cases[0].arms.without[0].tracePath, join(iteration, "runs", "groups", "without-1", "out", "trace.jsonl"));
      assert.equal(traceTokens(kept.cases[0].arms.with[0].tracePath), 10, "tokens come from the copy");
      assert.equal(statSync(join(dest, "sealed")).mode & 0o777, 0, "the copy stays sealed");
      assert.equal(statSync(join(tmp, "e-1", "sealed")).mode & 0o777, 0, "the source is sealed again");
      chmodSync(join(dest, "sealed"), 0o700);
      assert.equal(readFileSync(join(dest, "sealed", "home", "cwd", "notes.md"), "utf8"), "# Notes");
      assert.ok(!existsSync(join(dest, "sealed", "home", ".aws")), "only the run's working folder is copied");
      assert.ok(!existsSync(join(iteration, "runs", "groups", "without-1", "sealed")), "a run with nothing sealed has nothing to copy");
    } finally {
      chmodSync(join(tmp, "e-1"), 0o700);
      chmodSync(join(tmp, "e-1", "sealed"), 0o700);
    }
  });
  it("warns about a run it can't copy, keeps that run's trace where it was, and carries on", () => {
    const tmp = tree({ "e-1/out/trace.jsonl": TRACE, "e-2/out/trace.jsonl": TRACE });
    const iteration = join(tree({}), "iteration-1");
    // A file where the first run's copy should go makes its copy fail.
    mkdirSync(join(iteration, "runs", "c"), { recursive: true });
    writeFileSync(join(iteration, "runs", "c", "with-1"), "in the way");
    const first = join(tmp, "e-1", "out", "trace.jsonl");
    const result = { schemaVersion: 1, cases: [{ name: "c", arms: { with: [{ tracePath: first, graders: [] }, { tracePath: join(tmp, "e-2", "out", "trace.jsonl"), graders: [] }] } }] };
    const warnings = [];
    const kept = preserveRuns(result, iteration, (m) => warnings.push(m));
    assert.equal(kept.cases[0].arms.with[0].tracePath, first, "the run that failed keeps its trace where it was");
    assert.equal(kept.cases[0].arms.with[1].tracePath, join(iteration, "runs", "c", "with-2", "out", "trace.jsonl"), "the next run is still copied");
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /^could not copy run c\/with-1 into the iteration: .*; its trace stays at .*e-1/);
  });
  it("removes a partial copy before it warns, so nothing the plugin wrote is left open", () => {
    const tmp = tree({ "e-1/out/trace.jsonl": TRACE, "e-1/sealed/home/cwd/a.md": "copied first", "e-1/sealed/home/cwd/z.md": "unreadable" });
    chmodSync(join(tmp, "e-1", "sealed", "home", "cwd", "z.md"), 0o000);
    chmodSync(join(tmp, "e-1", "sealed"), 0o000);
    const iteration = join(tree({}), "iteration-1");
    const dest = join(iteration, "runs", "c", "with-1");
    const result = { schemaVersion: 1, cases: [{ name: "c", arms: { with: [{ tracePath: join(tmp, "e-1", "out", "trace.jsonl"), graders: [] }] } }] };
    const seen = [];
    try {
      const kept = preserveRuns(result, iteration, (m) => seen.push([m, existsSync(dest)]));
      assert.equal(seen.length, 1, "the copy failed");
      assert.equal(seen[0][1], false, "the partial copy was gone when the warning printed");
      assert.match(seen[0][0], /could not copy run c\/with-1/);
      assert.equal(kept.cases[0].arms.with[0].tracePath, result.cases[0].arms.with[0].tracePath);
      assert.equal(statSync(join(tmp, "e-1", "sealed")).mode & 0o777, 0, "the source is sealed again");
    } finally {
      chmodSync(join(tmp, "e-1", "sealed"), 0o700);
      chmodSync(join(tmp, "e-1", "sealed", "home", "cwd", "z.md"), 0o600);
    }
  });
  it("runs after each claude plugin eval call that has an output folder, and rewrites result.json", () => {
    const tmp = tree({ "e-9/out/trace.jsonl": TRACE });
    const iteration = join(tree({}), "iteration-2");
    const doc = { schemaVersion: 1, cases: [{ name: "c", arms: { with: [{ tracePath: join(tmp, "e-9", "out", "trace.jsonl"), graders: [] }] } }] };
    const { result } = runPluginEval({ pluginDir: "p", runs: 1, maxCostUsd: 1, keepTemp: true, outputDir: iteration }, (cmd, a) => {
      writeFileSync(a[a.indexOf("--json") + 1], JSON.stringify(doc));
      return { status: 0 };
    });
    const moved = join(iteration, "runs", "c", "with-1", "out", "trace.jsonl");
    assert.equal(result.cases[0].arms.with[0].tracePath, moved);
    assert.equal(JSON.parse(readFileSync(join(iteration, "result.json"), "utf8")).cases[0].arms.with[0].tracePath, moved);
  });
});

describe("buildPlugin and casesFolder", () => {
  it("SC-24: installs the skill and its neighbours as skills of a temporary plugin, never as commands, without evals/ or the workspace", () => {
    const root = tree({ "demo/SKILL.md": SKILL, "demo/evals/c/prompt.md": "p", "demo/demo-workspace/x": "", "other/SKILL.md": SKILL.replace("demo", "other") });
    const plugin = buildPlugin({ skillDir: join(root, "demo"), neighbours: [join(root, "other")], cases: { q1: { "prompt.md": "hi", "graders/g.md": "---\ntype: regex\n---\n" } } });
    assert.ok(existsSync(join(plugin, ".claude-plugin", "plugin.json")));
    assert.ok(existsSync(join(plugin, "skills", "demo", "SKILL.md")));
    assert.ok(existsSync(join(plugin, "skills", "other", "SKILL.md")));
    assert.ok(!existsSync(join(plugin, "skills", "demo", "evals")));
    assert.ok(!existsSync(join(plugin, "skills", "demo", "demo-workspace")));
    assert.ok(!existsSync(join(plugin, "commands")), "no skill is installed as a command");
    assert.equal(readFileSync(join(plugin, "evals", "q1", "prompt.md"), "utf8"), "hi");
  });
  it("copies the development cases, or the held-out ones", () => {
    const dir = join(tree({ "demo/SKILL.md": SKILL, "demo/evals/scope.json": "{}", "demo/evals/a/prompt.md": "a", "demo/evals/held-out/h/prompt.md": "h" }), "demo");
    assert.ok(existsSync(join(casesFolder(dir), "a", "prompt.md")));
    assert.ok(!existsSync(join(casesFolder(dir), "scope.json")));
    assert.ok(existsSync(join(casesFolder(dir, { heldOut: true }), "h", "prompt.md")));
  });
});

describe("runPluginEval", () => {
  it("reads the result document whatever the exit code, and fails with stderr when there is none", () => {
    const json = join(tree({ "x": "" }), "r.json");
    const fake = (cmd, args) => {
      writeFileSync(args[args.indexOf("--json") + 1], '{"schemaVersion":1,"cases":[]}');
      return { status: 1, stderr: "" };
    };
    assert.deepEqual(runPluginEval({ pluginDir: "p", runs: 1, maxCostUsd: 1, json }, fake).result, { schemaVersion: 1, cases: [] });
    assert.throws(() => runPluginEval({ pluginDir: "p", runs: 1, maxCostUsd: 1, json: `${json}.missing` }, () => ({ status: 2, stderr: "Not logged in" })), /Not logged in/);
  });
});

describe("traces", () => {
  const trace = join(tree({ "t.jsonl": [
    '{"type":"system","subtype":"init"}',
    '{"type":"assistant","message":{"content":[{"type":"text","text":"x"},{"type":"tool_use","id":"t1","name":"Bash","input":{"command":"ls"}}]}}',
    '{"type":"assistant","message":{"content":[{"type":"tool_use","id":"t2","name":"Skill","input":{"skill":"p:demo"}}]}}',
    '{"type":"result","usage":{"input_tokens":8,"cache_creation_input_tokens":100,"cache_read_input_tokens":1000,"output_tokens":20}}',
  ].join("\n") }), "t.jsonl");
  it("sums the result line's tokens", () => {
    assert.equal(traceTokens(trace), 1128);
    assert.equal(traceTokens("/no/such/trace.jsonl"), null);
  });
  it("finds the first tool called", () => {
    assert.deepEqual(traceFirstTool(trace), { name: "Bash", input: { command: "ls" } });
  });
});

describe("readRuns: a proof records only the model that ran it", () => {
  const result = (modelOverride) => JSON.stringify({ schemaVersion: 1, ...(modelOverride ? { suite: { modelOverride } } : {}), cases: [] });
  it("refuses a result whose model differs from the frozen one, or names none, with both names", () => {
    const dir = tree({ "result.json": result("claude-haiku-5-5"), "frozen.json": JSON.stringify({ model: "claude-sonnet-5-5" }) });
    assert.throws(() => readRuns(join(dir, "result.json")), /frozen for claude-sonnet-5-5, but the result ran on claude-haiku-5-5/);
    const none = tree({ "result.json": result(null), "frozen.json": JSON.stringify({ model: "claude-sonnet-5-5" }) });
    assert.throws(() => readRuns(join(none, "result.json")), /frozen for claude-sonnet-5-5, but the result names no model/);
    const base = tree({ "result.json": result("claude-sonnet-5-5"), "previous.json": result("claude-haiku-5-5"), "frozen.json": JSON.stringify({ model: "claude-sonnet-5-5" }) });
    assert.throws(() => readRuns(join(base, "result.json"), { baseline: join(base, "previous.json") }), /but the baseline result ran on claude-haiku-5-5/);
  });
  it("accepts a match, and a freeze that names no model", () => {
    const same = tree({ "result.json": result("claude-sonnet-5-5"), "frozen.json": JSON.stringify({ model: "claude-sonnet-5-5" }) });
    assert.equal(readRuns(join(same, "result.json")).model, "claude-sonnet-5-5");
    const open = tree({ "result.json": result("claude-haiku-5-5"), "frozen.json": JSON.stringify({}) });
    assert.equal(readRuns(join(open, "result.json")).model, "claude-haiku-5-5");
  });
});

describe("readRuns", () => {
  it("attaches the frozen hashes written beside a claude plugin eval result", () => {
    const dir = join(tree({ "demo/SKILL.md": SKILL }), "demo");
    const results = tree({ "result.json": readFileSync(join(import.meta.dirname, "fixtures", "plugin-eval-result.json"), "utf8") });
    writeFileSync(join(results, "frozen.json"), JSON.stringify(freeze(dir)));
    const doc = readRuns(join(results, "result.json"));
    assert.equal(doc.runner, CLI);
    assert.equal(doc.frozen.content_hash, freeze(dir).content_hash);
    assert.equal(doc.cases.length, 5);
  });
});
