// Checks plugins.json, which defines every plugin and lists the skills in no plugin.
// Run from the repository root with: node --test
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
const root = join(import.meta.dirname, "..");
const skills = readdirSync(root, { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith(".") && existsSync(join(root, d.name, "SKILL.md")))
  .map((d) => d.name);
const { plugins, standalone } = JSON.parse(readFileSync(join(root, "plugins.json"), "utf8"));
const isStrings = (v) => Array.isArray(v) && v.every((s) => typeof s === "string" && s.length > 0);

it("lists plugins and standalone skills", () => {
  assert.ok(Array.isArray(plugins) && plugins.length > 0, "plugins must be a non-empty array");
  assert.ok(isStrings(standalone), "standalone must be an array of skill names");
});

describe("PL-1: every plugin has name, version, description, skills and keywords", () => {
  for (const p of plugins) {
    describe(p.name, () => {
      it("has a name of lower case, digits and single hyphens", () => {
        assert.match(p.name, /^[a-z0-9]+(-[a-z0-9]+)*$/);
      });
      it("has a version of the form x.y.z", () => {
        assert.match(p.version, /^\d+\.\d+\.\d+$/);
      });
      it("has a description", () => {
        assert.equal(typeof p.description, "string");
        assert.ok(p.description.trim().length > 0, "description is empty");
      });
      it("has skills that are skill folders", () => {
        assert.ok(isStrings(p.skills) && p.skills.length > 0, "skills must be a non-empty array of names");
        for (const s of p.skills) assert.ok(skills.includes(s), `${s} is not a skill folder`);
      });
      it("has keywords", () => {
        assert.ok(isStrings(p.keywords), "keywords must be an array of non-empty strings");
      });
    });
  }
  it("has plugin names that are unique", () => {
    const names = plugins.map((p) => p.name);
    assert.equal(new Set(names).size, names.length, "two plugins share a name");
  });
});

describe("PL-2: every skill is in a plugin or in standalone, never both", () => {
  for (const s of skills) {
    it(s, () => {
      const inPlugin = plugins.some((p) => p.skills.includes(s));
      const inStandalone = standalone.includes(s);
      assert.ok(inPlugin || inStandalone, `${s} is not in plugins.json; list it in a plugin's skills or in standalone`);
      assert.ok(!(inPlugin && inStandalone), `${s} is in a plugin and in standalone; keep it in one place`);
    });
  }
  it("lists in standalone only skill folders", () => {
    for (const s of standalone) assert.ok(skills.includes(s), `${s} in standalone is not a skill folder`);
  });
});

describe("PL-8: a plugin has five to seven keywords", () => {
  for (const p of plugins) {
    it(p.name, () => {
      assert.ok(p.keywords.length >= 5 && p.keywords.length <= 7, `${p.name} has ${p.keywords.length} keywords; use five to seven`);
    });
  }
});

describe("PL-9: a keyword is in one plugin only", () => {
  it("has no keyword in two plugins", () => {
    const owner = new Map();
    for (const p of plugins) {
      for (const k of p.keywords) {
        const key = k.toLowerCase();
        assert.ok(!owner.has(key), `"${k}" is a keyword of ${owner.get(key)} and ${p.name}`);
        owner.set(key, p.name);
      }
    }
  });
});
