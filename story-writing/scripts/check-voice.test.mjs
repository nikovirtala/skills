// Tests for check-voice.mjs. Run from the repository root with: node --test

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { checkVoice, countMarks, proseOf } from "./check-voice.mjs";

const lively = "Can you believe it? — I guess it works! 😁 (Mostly.) ".repeat(20);
const flat = "The build ran on Tuesday and it passed every check it has. ".repeat(20);
const of = (r, check) => r.findings.filter((f) => f.check === check).map((f) => f.mark);

describe("proseOf", () => {
  it("leaves out front matter, imports, headings, code, quotes and link targets", () => {
    const draft = [
      "---",
      "title: Really?",
      "---",
      'import Figure from "x";',
      "## Why?",
      "I [read](https://example.com/?a=1) it.",
      "<blockquote>",
      "Who said this?",
      "</blockquote>",
      "> And this?",
      'She asked "what now?" and left.',
      "`a ? b : c`",
    ].join("\n");
    assert.equal(proseOf(draft).replace(/\s+/g, " ").trim(), "I read it. She asked and left.");
  });
});

describe("countMarks", () => {
  it("counts each mark once: spaced en dashes, closed em dashes, runs of ?, emoji and smileys", () => {
    const { words, counts } = countMarks("Perhaps — or then not – who knows?? 😁 I guess it's pretty-ish (?) :)");
    assert.equal(words, 10);
    assert.deepEqual(counts, { dashes: 2, questions: 2, exclamations: 0, emoji: 2, asides: 1, softeners: 3 });
  });
  it("doesn't take a hyphen or a range for a dash", () => {
    assert.equal(countMarks("A well-known fact from 2018–2023.").counts.dashes, 0);
  });
});

describe("checkVoice", () => {
  it("names the marks a draft lost", () => {
    const r = checkVoice(flat, [lively]);
    assert.deepEqual(of(r, "flattened"), ["dashes", "questions", "exclamations", "emoji", "asides", "softeners"]);
  });
  it("names the marks a draft has too many of", () => {
    assert.deepEqual(of(checkVoice(lively, [flat]), "inflated"), ["dashes", "questions", "exclamations", "emoji", "asides", "softeners"]);
  });
  it("finds nothing in the author's own writing, or in a draft too short to tell", () => {
    assert.deepEqual(checkVoice(lively, [lively]).findings, []);
    assert.deepEqual(checkVoice("It ran.", [lively]).findings, []);
  });
  it("leaves out an ignored mark but still counts it", () => {
    const r = checkVoice(flat, [lively], ["emoji"]);
    assert.ok(!of(r, "flattened").includes("emoji"));
    assert.equal(r.marks.emoji.count, 0);
  });
});

describe("the command", () => {
  const script = fileURLToPath(new URL("./check-voice.mjs", import.meta.url));
  const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });
  const dir = mkdtempSync(join(tmpdir(), "voice-"));
  mkdirSync(join(dir, "own"));
  writeFileSync(join(dir, "own", "post.md"), lively);
  writeFileSync(join(dir, "own", "sleeve.svg"), "<svg>?????</svg>");
  writeFileSync(join(dir, "draft.md"), flat);

  it("exits 0 with findings and 2 on a usage error, and reads only prose files", () => {
    const r = run(join(dir, "draft.md"), "--author", join(dir, "own"));
    assert.equal(r.status, 0);
    assert.match(r.stdout, /questions .*flattened/);
    assert.match(r.stdout, /against 180 of the author's; 6 marks/);
    assert.equal(run(join(dir, "draft.md")).status, 2);
    assert.equal(run(join(dir, "draft.md"), "--author", join(dir, "own"), "--ignore", "nope").status, 2);
  });
});
