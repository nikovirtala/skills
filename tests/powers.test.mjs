// Checks each Kiro power's plugin.json, as scripts/build-plugins.mjs makes it
// from plugins.json (PL-7, the manifest): the six fields Kiro's Create page
// requires, only fields the Agent Plugins 1.0.0 schema allows, and a name that
// meets its rule. storytelling's manifest is the design's example.
// Run from the repository root with: node --test
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { after, describe, it } from "node:test";
import { buildPowerManifests, buildPowers } from "../scripts/build-plugins.mjs";
const root = join(import.meta.dirname, "..");
const { plugins } = JSON.parse(readFileSync(join(root, "plugins.json"), "utf8"));
const manifests = buildPowerManifests(root);

// From https://agent-plugins.org/schemas/1.0.0/plugin.schema.json
const SCHEMA_ID = "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json";
const SCHEMA_KEYS = ["$schema", "name", "version", "description", "author", "homepage", "repository", "license", "keywords", "extensions"];
const NAME_RULE = /^(?!.*(?:--|\.\.))[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/;
const KIRO_REQUIRED = ["$schema", "name", "version", "description", "author", "keywords"];

describe("PL-7: each power's plugin.json", () => {
  it("has one manifest per plugin", () => {
    assert.deepEqual(Object.keys(manifests).sort(), plugins.map((p) => p.name).sort());
  });
  for (const p of plugins) {
    describe(p.name, () => {
      const m = JSON.parse(manifests[p.name]);
      it("has the six fields Kiro requires", () => {
        for (const k of KIRO_REQUIRED) assert.ok(m[k] !== undefined && m[k] !== "", `${p.name}'s plugin.json has no ${k}`);
        assert.equal(m.$schema, SCHEMA_ID);
        assert.equal(typeof m.author.name, "string");
      });
      it("has only fields the Agent Plugins schema allows", () => {
        for (const k of Object.keys(m)) assert.ok(SCHEMA_KEYS.includes(k), `${k} is not in the Agent Plugins schema`);
        for (const k of Object.keys(m.author)) assert.ok(["name", "email", "url"].includes(k), `author.${k} is not in the schema`);
      });
      it("has a name that meets the Agent Plugins rule", () => {
        assert.ok(m.name.length <= 64 && NAME_RULE.test(m.name), `${m.name} breaks the Agent Plugins name rule`);
      });
      it("copies version, description and keywords from plugins.json", () => {
        assert.equal(m.version, p.version);
        assert.equal(m.description, p.description);
        assert.deepEqual(m.keywords, p.keywords);
      });
    });
  }
});

it("writes storytelling's plugin.json as the design's example", () => {
  const expected = {
    $schema: "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
    name: "storytelling",
    // Bumped by hand with every change to the plugin (decision 9rp8rc7v), so it is not pinned here.
    version: plugins.find((p) => p.name === "storytelling").version,
    description: "Write true stories, blog posts and talks in the author's own voice, and keep the voice file current.",
    author: { name: "Niko Virtala", url: "https://github.com/nikovirtala" },
    keywords: ["write the blog post", "tell the story of this project", "write a profile", "structure this talk", "update the voice file", "this doesn't sound like me"],
    repository: "https://github.com/nikovirtala/skills",
  };
  const out = mkdtempSync(join(tmpdir(), "powers-"));
  try {
    buildPowers(root, out);
    assert.deepEqual(JSON.parse(readFileSync(join(out, "storytelling", "plugin.json"), "utf8")), expected);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

// Every file under dir, as relative path -> contents; fails on anything that is not a file or folder.
function files(dir, base = dir) {
  const out = {};
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) Object.assign(out, files(p, base));
    else if (e.isFile()) out[relative(base, p)] = readFileSync(p);
    else assert.fail(`${relative(base, p)} is neither a file nor a folder`);
  }
  return out;
}

describe("PL-7: each power holds plugin.json and byte-for-byte copies of its skills, and nothing else", () => {
  const out = mkdtempSync(join(tmpdir(), "powers-"));
  after(() => rmSync(out, { recursive: true, force: true }));
  buildPowers(root, out);
  it("writes one folder per plugin", () => {
    assert.deepEqual(readdirSync(out).sort(), plugins.map((p) => p.name).sort());
  });
  for (const p of plugins) {
    it(p.name, () => {
      const expected = { "plugin.json": Buffer.from(manifests[p.name]) };
      for (const s of p.skills) {
        for (const [f, b] of Object.entries(files(join(root, s)))) expected[join("skills", s, f)] = b;
      }
      const actual = files(join(out, p.name));
      assert.deepEqual(Object.keys(actual).sort(), Object.keys(expected).sort());
      for (const f of Object.keys(expected)) assert.ok(actual[f].equals(expected[f]), `${p.name}/${f} differs from its source`);
    });
  }
});
