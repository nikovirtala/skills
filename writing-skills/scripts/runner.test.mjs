// Tests for runner.mjs. The claude CLI is replaced; nothing here runs a
// model. Run from the repository root with: node --test

import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { tree } from "./fixtures/tree.mjs";
import { buildPlugin, casesFolder, CLI, detectRunner, freeze, pluginEvalArgs, readRuns, runPluginEval, SUBAGENTS, traceFirstTool, traceTokens } from "./runner.mjs";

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
