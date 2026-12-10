// Tests for improve-description.mjs. The model call is replaced; nothing here
// runs claude. Run from the repository root with: node --test

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildPrompt, improveDescription, MAX_DESCRIPTION } from "./improve-description.mjs";

const evalResults = {
  description: "Release notes.",
  summary: { passed: 1, failed: 2, total: 3 },
  results: [
    { query: "write up what shipped", should_trigger: true, triggers: 0, runs: 3, pass: false },
    { query: "draft a commit message", should_trigger: false, triggers: 2, runs: 3, pass: false },
    { query: "notes for v2", should_trigger: true, triggers: 3, runs: 3, pass: true },
  ],
};
const opts = { skillName: "release-notes", skillContent: "# Release notes", currentDescription: "Release notes.", evalResults };

describe("SC-12 and SC-13: the descriptions writing-skills writes open with the condition for using the skill and list no steps", () => {
  it("asks for the trigger condition first and never the workflow, from the misses and the false triggers", () => {
    const p = buildPrompt({ ...opts, history: [{ description: "Old.", passed: 0, total: 3 }] });
    assert.match(p, /FAILED TO TRIGGER[^]*"write up what shipped" \(triggered 0\/3 times\)/);
    assert.match(p, /FALSE TRIGGERS[^]*"draft a commit message"/);
    assert.match(p, /<attempt train=0\/3>\nDescription: "Old\."/);
    assert.match(p, /Open with the condition for using the skill/);
    assert.match(p, /Never describe the skill's steps or workflow/);
  });
});

describe("improveDescription", () => {
  it("parses the description from its tags", () => {
    const { description } = improveDescription(opts, () => '<new_description>"Use when a release needs notes."</new_description>');
    assert.equal(description, "Use when a release needs notes.");
  });
  it("asks once more when the answer is over 1,024 characters", () => {
    const answers = [`<new_description>${"x".repeat(MAX_DESCRIPTION + 1)}</new_description>`, "<new_description>Use when short.</new_description>"];
    const prompts = [];
    const { description, transcript } = improveDescription(opts, (p) => (prompts.push(p), answers.shift()));
    assert.equal(description, "Use when short.");
    assert.equal(prompts.length, 2);
    assert.match(prompts[1], /over the 1024-character hard limit/);
    assert.equal(transcript.over_limit, true);
  });
});
