// Tests for generate-report.mjs. Run from the repository root with: node --test

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { aggregateRuns, escapeHtml, generateHtml, scoreClass } from "./generate-report.mjs";

const fixtures = join(import.meta.dirname, "fixtures");

describe("generateHtml", () => {
  it("writes the same page as upstream's generate_report.py for the same history", () => {
    const data = JSON.parse(readFileSync(join(fixtures, "report-history.json"), "utf8"));
    const upstream = readFileSync(join(fixtures, "report-upstream.html"), "utf8");
    assert.equal(generateHtml(data, { skillName: "rel's" }) + "\n", upstream);
  });
  it("adds a refresh tag only when asked", () => {
    assert.ok(generateHtml({ history: [] }, { autoRefresh: true }).includes('http-equiv="refresh"'));
    assert.ok(!generateHtml({ history: [] }).includes('http-equiv="refresh"'));
  });
});

describe("helpers", () => {
  it("counts triggers for positives and non-triggers for negatives", () => {
    assert.deepEqual(aggregateRuns([{ should_trigger: true, triggers: 2, runs: 3 }, { should_trigger: false, triggers: 1, runs: 3 }]), [4, 6]);
  });
  it("colours scores at 0.8 and 0.5", () => {
    assert.equal(scoreClass(4, 5), "score-good");
    assert.equal(scoreClass(1, 2), "score-ok");
    assert.equal(scoreClass(0, 0), "score-bad");
  });
  it("escapes as Python's html.escape does", () => {
    assert.equal(escapeHtml(`<a href="x">'&'</a>`), "&lt;a href=&quot;x&quot;&gt;&#x27;&amp;&#x27;&lt;/a&gt;");
  });
});
