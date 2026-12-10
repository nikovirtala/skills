// Tests for package-skill.mjs. Run from the repository root with: node --test

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { packageFiles, packageSkill, refusal, unzip, zip } from "./package-skill.mjs";
import { tree } from "./fixtures/tree.mjs";

const SKILL = "---\nname: demo\ndescription: Use when testing.\n---\n\n# Demo\n";

describe("zip and unzip", () => {
  it("round-trips stored and deflated entries", () => {
    const entries = [
      { name: "a/b.txt", data: Buffer.from("x".repeat(1000)) },
      { name: "a/é.bin", data: Buffer.from([1, 2, 3]) },
      { name: "a/empty", data: Buffer.alloc(0) },
    ];
    assert.deepEqual(unzip(zip(entries)), entries);
  });
  it("is reproducible: the same files give the same bytes", () => {
    const entries = [{ name: "f", data: Buffer.from("same") }];
    assert.ok(zip(entries).equals(zip(entries)));
  });
});

describe("packageSkill", () => {
  it("SC-48: packages an unproven skill, leaving out evals/ and the workspace, and says it is unproven", () => {
    const dir = tree({ "demo/SKILL.md": SKILL, "demo/scripts/x.mjs": "1", "demo/evals/case/prompt.md": "p", "demo/demo-workspace/o.txt": "o", "demo/__pycache__/c.pyc": "" });
    const out = join(tmpdir(), `pkg-${process.pid}-${Date.now()}`);
    const r = packageSkill(join(dir, "demo"), out);
    assert.deepEqual(r.files, ["SKILL.md", "scripts/x.mjs"]);
    assert.equal(r.state, "unproven");
    assert.deepEqual(unzip(readFileSync(r.file)).map((e) => e.name), ["demo/SKILL.md", "demo/scripts/x.mjs"]);
  });
  it("SC-48: packages a regressed skill and says so, never refusing it for its verdict", () => {
    const ledger = '{"schema":"skill-ledger/v1","kind":"proof","date":"2026-12-01","verdict":"regression"}\n';
    const dir = tree({ "demo/SKILL.md": SKILL, "demo/evals/ledger.jsonl": ledger });
    const r = packageSkill(join(dir, "demo"), join(dir, "out"));
    assert.equal(r.state, "regressed");
  });
  it("requires exactly one SKILL.md, at the top", () => {
    assert.match(refusal(tree({ "x.md": "" })), /no SKILL.md/);
    assert.match(refusal(tree({ "SKILL.md": SKILL, "nested/SKILL.md": SKILL })), /2 SKILL.md files/);
    assert.match(refusal(tree({ "SKILL.md": "no frontmatter" })), /frontmatter/);
    assert.match(refusal(join(tree({ "demo/SKILL.md": SKILL.replace("name: demo", "name: other") }), "demo")), /differs from its folder/);
    assert.equal(refusal(join(tree({ "demo/SKILL.md": SKILL, "demo/evals/other/SKILL.md": SKILL }), "demo")), null, "a SKILL.md under evals/ is not packaged");
  });
  it("leaves only build artefacts and evals out", () => {
    const dir = tree({ "SKILL.md": SKILL, "references/r.md": "r", "x.pyc": "", "node_modules/m.js": "" });
    assert.deepEqual(packageFiles(dir), ["SKILL.md", "references/r.md"]);
  });
});
