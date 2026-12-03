// Tests for check-quotes.mjs. Run from the repository root with: node --test

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { checkQuotes, findQuote, linksOf, normalize, quotesOf, readMaterial } from "./check-quotes.mjs";

const material = [
  { name: "chat.md", text: normalize("Niko: Plan application failed. That one line hid everything — the model, the SQL error and the stack.") },
  { name: "notes.txt", text: normalize("I wanted the factory to fix what agents trip over before a second agent trips over it.") },
];

describe("normalize", () => {
  it("makes quote marks, apostrophes, dashes, emphasis and spaces uniform", () => {
    assert.equal(normalize("“It’s *really* —\n  done…”"), "\"It's really - done...\"");
  });
});

describe("quotesOf", () => {
  it("reads straight, curly and guillemet quotes and blockquotes, and skips code and one-word quotes", () => {
    const draft = [
      'He said "that one line hid everything" and left.',
      "She wrote “the model, the SQL error” in the log.",
      "« plan application failed », the log said.",
      "> I wanted the factory to fix it.",
      'A "word" alone, and `"in code" here`.',
      "```",
      '"inside a fence" too',
      "```",
    ].join("\n");
    assert.deepEqual(
      quotesOf(draft).map((q) => [q.line, q.kind, q.text]),
      [
        [1, "inline", "that one line hid everything"],
        [2, "inline", "the model, the SQL error"],
        [3, "inline", "plan application failed"],
        [4, "block", "I wanted the factory to fix it."],
      ],
    );
  });
});

describe("findQuote", () => {
  it("finds an exact quote, whatever its quote marks and dashes", () => {
    assert.deepEqual(findQuote("That one line hid everything - the model", material), { found: "exact", source: "chat.md" });
  });

  it("finds the parts of a quote cut with an ellipsis", () => {
    assert.equal(findQuote("I wanted the factory to fix … before a second agent trips over it", material).found, "exact");
  });

  it("tells a quote found only with other capitals", () => {
    assert.deepEqual(findQuote("plan application failed", material), { found: "case", source: "chat.md" });
  });

  it("names the longest opening found when the rest was polished", () => {
    assert.deepEqual(findQuote("I wanted the factory to repair what agents stumble on", material), {
      found: "no",
      source: null,
      opening: "I wanted the factory to",
      openingSource: "notes.txt",
    });
  });
});

describe("checkQuotes", () => {
  it("refuses a quote not in the material, warns about capitals, passes exact ones, and lists links", () => {
    const draft = [
      'The log said "Plan application failed." Nothing more.',
      'Later he called it "plan application failed" in a talk.',
      'He told me "the stack was the whole story" once.',
      "See [the post](https://example.com/post) and https://example.com/other.",
    ].join("\n");
    const { findings, links } = checkQuotes(draft, material);
    assert.deepEqual(
      findings.map((f) => [f.line, f.level]),
      [
        [2, "warning"],
        [3, "error"],
      ],
    );
    assert.deepEqual(links, ["https://example.com/post", "https://example.com/other"]);
  });
});

describe("linksOf", () => {
  it("lists each web link once, without trailing punctuation", () => {
    assert.deepEqual(linksOf("a https://x.org/a, b https://x.org/a. c <https://x.org/b>"), ["https://x.org/a", "https://x.org/b"]);
  });
});

describe("readMaterial", () => {
  it("reads text files under the paths, and skips binaries and dot directories", () => {
    const dir = mkdtempSync(join(tmpdir(), "check-quotes-"));
    mkdirSync(join(dir, ".git"));
    writeFileSync(join(dir, "a.md"), "One  line\n");
    writeFileSync(join(dir, "b.bin"), Buffer.from([1, 0, 2]));
    writeFileSync(join(dir, ".git", "c"), "hidden");
    assert.deepEqual(readMaterial([dir], dir), [{ name: "a.md", text: "One line" }]);
  });
});
