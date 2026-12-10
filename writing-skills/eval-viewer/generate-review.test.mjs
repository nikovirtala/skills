// Tests for generate-review.mjs. Run from the repository root with: node --test

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { createServer, request } from "node:http";
import { join } from "node:path";
import { describe, it } from "node:test";
import { embedFile, findRuns, generateHtml, handler, loadPreviousIteration, TEMPLATE } from "./generate-review.mjs";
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
