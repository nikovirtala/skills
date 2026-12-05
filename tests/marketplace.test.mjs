// Checks the Claude Code plugin marketplace in .claude-plugin/marketplace.json:
// it is what scripts/build-plugins.mjs makes of plugins.json (PL-5, PL-6), its
// entry with every skill lists every skill folder, and the build touches no
// skill folder (PL-4).
// Run from the repository root with: node --test
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { describe, it } from "node:test";
import { build, buildMarketplace, EVERY_SKILL, MARKETPLACE } from "../scripts/build-plugins.mjs";
const root = join(import.meta.dirname, "..");
const skills = readdirSync(root, { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith(".") && existsSync(join(root, d.name, "SKILL.md")))
  .map((d) => d.name)
  .sort();
const text = readFileSync(join(root, MARKETPLACE), "utf8");
const marketplace = JSON.parse(text);
const { plugins } = JSON.parse(readFileSync(join(root, "plugins.json"), "utf8"));

it("names the marketplace and its owner", () => {
  assert.match(marketplace.name ?? "", /^[a-z0-9]+(-[a-z0-9]+)*$/, "use a lower-case, hyphenated name");
  assert.ok(marketplace.owner?.name, "owner.name is required");
});

it("PL-6: matches what plugins.json produces", () => {
  assert.ok(text === buildMarketplace(root), "marketplace.json is out of date; run node scripts/build-plugins.mjs");
});

describe("PL-5: one entry per plugin, with its name, description and skills", () => {
  for (const p of plugins) {
    it(p.name, () => {
      const e = marketplace.plugins.find((x) => x.name === p.name);
      assert.ok(e, `${p.name} has no entry in marketplace.json`);
      assert.equal(e.description, p.description);
      assert.deepEqual(e.skills, p.skills.map((s) => `./${s}`));
      assert.equal(e.source, "./");
      assert.equal(e.strict, false);
    });
  }
  it("has no other entries", () => {
    assert.deepEqual(
      marketplace.plugins.map((e) => e.name).sort(),
      [EVERY_SKILL.name, ...plugins.map((p) => p.name)].sort(),
    );
  });
});

it("PL-19: has a nikovirtala-skills entry with every skill folder, standalone ones included, in alphabetical order", () => {
  const e = marketplace.plugins.find((x) => x.name === "nikovirtala-skills");
  assert.ok(e, "nikovirtala-skills has no entry in marketplace.json");
  assert.deepEqual(e.skills, skills.map((name) => `./${name}`), "the nikovirtala-skills entry must list every skill folder");
  assert.equal(e.source, "./");
  assert.equal(e.strict, false);
});

it("has no nikovirtala entry, the old name of nikovirtala-skills", () => {
  assert.ok(!marketplace.plugins.some((e) => e.name === "nikovirtala"), "rename the nikovirtala entry to nikovirtala-skills");
});

// Every file under dir, as relative path -> sha256, following no links.
function snapshot(dir) {
  const out = {};
  const walk = (d) => {
    for (const ent of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, ent.name);
      if (ent.isDirectory()) walk(p);
      else out[relative(dir, p)] = ent.isFile() ? createHash("sha256").update(readFileSync(p)).digest("hex") : "link";
    }
  };
  walk(dir);
  return out;
}

it("PL-4: the build writes nothing but marketplace.json", () => {
  const tmp = mkdtempSync(join(tmpdir(), "build-plugins-"));
  try {
    cpSync(root, tmp, { recursive: true, filter: (src) => !/[/\\](\.git|node_modules)$/.test(src) });
    const before = snapshot(tmp);
    build(tmp);
    const after = snapshot(tmp);
    delete before[MARKETPLACE];
    delete after[MARKETPLACE];
    assert.deepEqual(after, before);
    assert.ok(statSync(join(tmp, MARKETPLACE)).isFile());
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
