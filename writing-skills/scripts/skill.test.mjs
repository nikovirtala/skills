// Tests for skill.mjs. Run from the repository root with: node --test

import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { tree } from "./fixtures/tree.mjs";
import { readScope } from "./skill.mjs";
import { caseFiles, casesHash, contentFiles, contentHash, heldOutFiles, listFiles, neighbourHash, parseSkillMd, siblingSkills } from "./skill.mjs";

describe("parseSkillMd", () => {
  it("reads plain, quoted and folded values, and where the body starts", () => {
    const r = parseSkillMd('---\nname: my-skill\ndescription: "Use when \\"x\\"."\nlicense: >\n  Apache\n  2.0\n---\n\n# Body\n');
    assert.equal(r.error, null);
    assert.deepEqual(r.fields, { name: "my-skill", description: 'Use when "x".', license: "Apache 2.0" });
    assert.equal(r.bodyLine, 8);
    assert.equal(r.body, "\n# Body\n");
  });
  it("keeps a nested map as text", () => {
    assert.equal(parseSkillMd("---\nname: a\nmetadata:\n  team: x\n---\n").fields.metadata, "  team: x");
  });
  it("says why frontmatter can't be read", () => {
    assert.match(parseSkillMd("# no frontmatter").error, /no frontmatter/);
    assert.match(parseSkillMd("---\nname: a\n").error, /no closing/);
    assert.match(parseSkillMd("---\nname: a\nname: b\n---\n").error, /twice/);
    assert.match(parseSkillMd("---\njust text\n---\n").error, /not "key: value"/);
    assert.match(parseSkillMd('---\ndescription: "open\n---\n').error, /quote/);
  });
});

describe("files and hashes", () => {
  const dir = tree({
    "SKILL.md": "---\nname: s\n---\n",
    "scripts/a.mjs": "1",
    "evals/scope.json": "{}",
    "evals/ledger.jsonl": "",
    "evals/case-a/prompt.md": "p",
    "evals/results/x/aggregate-result.json": "{}",
    "evals/held-out/h1/prompt.md": "h",
    "s-workspace/iteration-1/out.txt": "o",
    "node_modules/x.js": "",
    ".DS_Store": "",
  });
  it("lists the content outside evals/ and the workspace", () => {
    assert.deepEqual(contentFiles(dir), ["SKILL.md", "scripts/a.mjs"]);
  });
  it("lists the development cases without scope, ledger, results or held-out cases", () => {
    assert.deepEqual(caseFiles(dir), ["case-a/prompt.md"]);
    assert.deepEqual(heldOutFiles(dir), ["h1/prompt.md"]);
  });
  it("changes the content hash on an edit or a rename, not on the ledger", () => {
    const before = contentHash(dir);
    const cases = casesHash(dir);
    writeFileSync(join(dir, "evals", "ledger.jsonl"), "{}\n");
    assert.equal(contentHash(dir), before);
    assert.equal(casesHash(dir), cases);
    writeFileSync(join(dir, "scripts", "a.mjs"), "2");
    assert.notEqual(contentHash(dir), before);
    assert.match(before, /^sha256:[0-9a-f]{64}$/);
  });
  it("hashes neighbours in name order, whatever order they come in", () => {
    const root = tree({ "a/SKILL.md": "a", "b/SKILL.md": "b", "c/SKILL.md": "c", "d/x.md": "not a skill" });
    assert.deepEqual(siblingSkills(join(root, "a")).map((p) => p.slice(-1)), ["b", "c"]);
    assert.equal(neighbourHash([join(root, "b"), join(root, "c")]), neighbourHash([join(root, "c"), join(root, "b")]));
  });
  it("SC-53: hashes each neighbour's name and description only, which is what the model sees when it routes", () => {
    const skillMd = (name, d) => `---\nname: ${name}\ndescription: ${d}\n---\n\n# Body\n`;
    const root = tree({ "n/SKILL.md": skillMd("n", "Use when n."), "n/references/r.md": "r" });
    const before = neighbourHash([join(root, "n")]);
    writeFileSync(join(root, "n", "references", "r.md"), "changed");
    writeFileSync(join(root, "n", "SKILL.md"), `${skillMd("n", "Use when n.")}More body.\n`);
    assert.equal(neighbourHash([join(root, "n")]), before, "a body or reference edit leaves the listing as it was");
    writeFileSync(join(root, "n", "SKILL.md"), skillMd("n", "Use when something else."));
    assert.notEqual(neighbourHash([join(root, "n")]), before, "a new description changes it");
    writeFileSync(join(root, "n", "SKILL.md"), skillMd("renamed", "Use when n."));
    assert.notEqual(neighbourHash([join(root, "n")]), before, "a new name changes it");
  });
  it("lets the caller exclude folders", () => {
    assert.deepEqual(listFiles(dir, (rel, isDir) => isDir && rel !== "scripts"), ["SKILL.md", "scripts/a.mjs"]);
  });
});

describe("readScope", () => {
  it("reads the tools a skill's cases need, none by default", () => {
    assert.deepEqual(readScope(tree({ "SKILL.md": "x" })).tools, []);
    assert.deepEqual(readScope(tree({ "evals/scope.json": '{"tools":["Write","Bash(node *)"]}' })).tools, ["Write", "Bash(node *)"]);
  });
});
