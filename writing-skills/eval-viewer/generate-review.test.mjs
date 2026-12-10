// Tests for generate-review.mjs. Run from the repository root with: node --test

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer, request } from "node:http";
import { join } from "node:path";
import { describe, it } from "node:test";
import { blind, embedFile, findRuns, fromPluginEvalResult, generateHtml, handler, loadPreviousIteration, TEMPLATE } from "./generate-review.mjs";
import { tree } from "../scripts/fixtures/tree.mjs";

const workspace = () =>
  tree({
    "iteration-1/eval-0-groups/with_skill/outputs/notes.md": "# Notes",
    "iteration-1/eval-0-groups/with_skill/outputs/metrics.json": "{}",
    "iteration-1/eval-0-groups/with_skill/grading.json": '{"summary":{"pass_rate":1}}',
    "iteration-1/eval-0-groups/eval_metadata.json": '{"eval_id":0,"prompt":"Write notes </script>"}',
    "iteration-1/eval-1-empty/without_skill/outputs/out.png": "png",
    "iteration-1/eval-1-empty/without_skill/transcript.md": "## Eval Prompt\n\nAn empty release\n\n## Steps\n",
    "iteration-1/skill/outputs/ignored.txt": "the skill copy is skipped",
  });

describe("findRuns", () => {
  it("finds each folder with outputs/, its prompt, outputs and grading, by eval id", () => {
    const runs = findRuns(join(workspace(), "iteration-1"));
    assert.deepEqual(runs.map((r) => [r.id, r.eval_id, r.prompt]), [
      ["eval-0-groups-with_skill", 0, "Write notes </script>"],
      ["eval-1-empty-without_skill", null, "An empty release"],
    ]);
    assert.deepEqual(runs[0].outputs.map((o) => o.name), ["notes.md"]);
    assert.deepEqual(runs[0].grading, { summary: { pass_rate: 1 } });
    assert.equal(runs[1].outputs[0].type, "image");
  });
});

describe("a claude plugin eval iteration", () => {
  /** A result whose two runs kept their sandboxes: one opened, one still sealed. */
  function iteration() {
    const ws = tree({
      "open/out/trace.jsonl": '{"type":"result","result":"Here are the notes.","usage":{}}\n',
      "open/sealed/home/cwd/notes.md": "# Notes",
      "shut/out/trace.jsonl": '{"type":"result","result":"Done.","usage":{}}\n',
      "shut/sealed/home/cwd/notes.md": "# Hidden",
    });
    chmodSync(join(ws, "shut", "sealed"), 0o000);
    const run = (sandbox, passed) => ({ tracePath: join(ws, sandbox, "out", "trace.jsonl"), graders: [{ name: "has-headings", passed, explanation: "pattern found", scored: true }] });
    const result = { schemaVersion: 1, cases: [{ name: "groups", promptMarkdown: "---\nmax_turns: 5\n---\n\nWrite the notes.\n", arms: { with: [run("open", true)], without: [run("shut", false)] } }] };
    mkdirSync(join(ws, "iteration-1"));
    writeFileSync(join(ws, "iteration-1", "result.json"), JSON.stringify(result));
    return { ws, result };
  }
  it("reads each run's prompt, reply, kept files and graders, and says how to open a sealed sandbox", () => {
    const { ws } = iteration();
    try {
      const runs = findRuns(join(ws, "iteration-1"));
      assert.deepEqual(runs.map((r) => [r.id, r.prompt]), [["groups-with_skill-run-1", "Write the notes."], ["groups-without_skill-run-1", "Write the notes."]]);
      assert.deepEqual(runs[0].outputs.map((o) => [o.name, o.content]), [["reply.md", "Here are the notes."], ["notes.md", "# Notes"]]);
      assert.deepEqual(runs[0].grading.expectations, [{ text: "has-headings", passed: true, evidence: "pattern found" }]);
      assert.equal(runs[1].outputs[1].name, "sealed.txt");
      assert.match(runs[1].outputs[1].content, /chmod 700 .*shut .*shut\/sealed/);
    } finally {
      chmodSync(join(ws, "shut", "sealed"), 0o700);
    }
  });
});

describe("generateHtml", () => {
  it("embeds the data into upstream's viewer.html, whose bytes are unchanged", () => {
    const html = generateHtml(findRuns(join(workspace(), "iteration-1")), "demo");
    assert.ok(html.includes('const EMBEDDED_DATA = {"skill_name":"demo"'));
    assert.ok(!html.includes("Write notes </script>"), "an output can't close the page's script");
    // The sha256 of eval-viewer/viewer.html at anthropics/skills b9e19e6f.
    const sha = createHash("sha256").update(readFileSync(TEMPLATE)).digest("hex");
    assert.equal(sha, "a53213426ee1100441d701a3a0d49cda7a842f992d2c36463f4d3cc0258575fa");
  });
});

describe("--blind, for the grader's calibration", () => {
  it("embeds each run with no grading, so the viewer shows the outputs only", () => {
    const runs = findRuns(join(workspace(), "iteration-1"));
    assert.ok(runs.some((r) => r.grading), "the workspace has grading to hide");
    const hidden = blind(runs);
    assert.ok(hidden.every((r) => r.grading === null));
    assert.deepEqual(hidden.map((r) => r.outputs), runs.map((r) => r.outputs), "the outputs stay");
    const embedded = generateHtml(hidden, "demo").match(/const EMBEDDED_DATA = (.*);/)[1];
    assert.ok(!embedded.includes("pass_rate"), "no grade reaches the page's data");
  });
  it("is an option of the command, with --static", () => {
    const ws = join(workspace(), "iteration-1");
    const out = join(ws, "..", "blind.html");
    execFileSync(process.execPath, [join(import.meta.dirname, "generate-review.mjs"), ws, "--blind", "--static", out]);
    const embedded = readFileSync(out, "utf8").match(/const EMBEDDED_DATA = (.*);/)[1];
    assert.ok(embedded.includes('"grading":null') && !embedded.includes("pass_rate"));
  });
});

describe("embedFile and loadPreviousIteration", () => {
  it("embeds text inline and other files as data URIs", () => {
    const dir = tree({ "a.json": "{}", "b.bin": "x" });
    assert.deepEqual(embedFile(join(dir, "a.json")), { name: "a.json", type: "text", content: "{}" });
    assert.equal(embedFile(join(dir, "b.bin")).data_uri, "data:application/octet-stream;base64,eA==");
  });
  it("reads the previous iteration's feedback by run id", () => {
    const ws = workspace();
    const prev = join(ws, "iteration-1");
    writeFileSync(join(prev, "feedback.json"), '{"reviews":[{"run_id":"eval-0-groups-with_skill","feedback":"too long"},{"run_id":"gone","feedback":"x"}]}');
    const p = loadPreviousIteration(prev);
    assert.equal(p["eval-0-groups-with_skill"].feedback, "too long");
    assert.deepEqual(p.gone, { feedback: "x", outputs: [] });
  });
});

describe("handler", () => {
  it("serves the page and saves feedback", async () => {
    const ws = join(workspace(), "iteration-1");
    const feedbackPath = join(ws, "feedback.json");
    const server = createServer(handler({ workspace: ws, skillName: "demo", feedbackPath, previous: {}, benchmarkPath: null }));
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const port = server.address().port;
    const call = (method, path, body) =>
      new Promise((resolve, reject) => {
        const req = request({ host: "127.0.0.1", port, method, path }, (res) => {
          let data = "";
          res.on("data", (c) => (data += c));
          res.on("end", () => resolve([res.statusCode, data]));
        });
        req.on("error", reject);
        req.end(body);
      });
    try {
      assert.equal((await call("GET", "/"))[0], 200);
      assert.deepEqual(await call("POST", "/api/feedback", '{"reviews":[]}'), [200, '{"ok":true}']);
      assert.equal(readFileSync(feedbackPath, "utf8"), '{\n  "reviews": []\n}\n');
      assert.equal((await call("POST", "/api/feedback", "[]"))[0], 500);
      assert.equal((await call("GET", "/nope"))[0], 404);
    } finally {
      server.close();
    }
  });
});
