// Checks the root Antigravity plugin manifest in .antigravity-plugin/plugin.json:
// it matches what scripts/build-plugins.mjs produces, uses only fields from the
// Antigravity v1 plugin schema (additionalProperties: false), uses the native
// schema rather than agent-plugins.org so `skills` resolves root skill folders,
// leaves no Antigravity MCP/hooks/rules setup at the repository root, and keeps
// every root SKILL.md body within Antigravity's 24,000-byte preloaded limit.
// Run from the repository root with: node --test
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { ANTIGRAVITY_MANIFEST, ANTIGRAVITY_SCHEMA, buildAntigravityManifest, EVERY_SKILL } from "../scripts/build-plugins.mjs";
const root = join(import.meta.dirname, "..");
const skills = readdirSync(root, { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith(".") && existsSync(join(root, d.name, "SKILL.md")))
  .map((d) => d.name)
  .sort();
const text = readFileSync(join(root, ANTIGRAVITY_MANIFEST), "utf8");
const manifest = JSON.parse(text);

const ALLOWED_KEYS = new Set([
  "$schema",
  "name",
  "displayName",
  "display_name",
  "description",
  "version",
  "disabled",
  "logo",
  "suggestedPrompts",
  "suggested_prompts",
  "skills",
  "author",
  "homepage",
  "repository",
  "license",
  "keywords",
  "extensions",
]);

it("matches what buildAntigravityManifest produces", () => {
  assert.equal(text, buildAntigravityManifest(root), `${ANTIGRAVITY_MANIFEST} is out of date; run node scripts/build-plugins.mjs`);
});

describe("Antigravity v1 plugin manifest", () => {
  it("uses the native Antigravity schema and only allowed keys", () => {
    assert.equal(manifest.$schema, ANTIGRAVITY_SCHEMA);
    for (const k of Object.keys(manifest)) {
      assert.ok(ALLOWED_KEYS.has(k), `unknown key ${k} in ${ANTIGRAVITY_MANIFEST}`);
    }
  });

  it("sets a valid kebab-case name, displayName, description, semver version, author and repository", () => {
    assert.equal(manifest.name, EVERY_SKILL.name);
    assert.match(manifest.name, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.ok(typeof manifest.displayName === "string" && manifest.displayName.length > 0);
    assert.ok(!/^(Antigravity|Gemini|Claude|Cursor)\b/i.test(manifest.displayName), "displayName must not start with a client brand");
    assert.ok(typeof manifest.description === "string" && manifest.description.trim().length > 0);
    assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
    assert.ok(typeof manifest.author?.name === "string" && manifest.author.name.length > 0);
    assert.match(manifest.author?.url ?? "", /^https:\/\//);
    assert.match(manifest.repository ?? "", /^https:\/\//);
  });

  it("points skills at the repository root without leaving Antigravity-only root components", () => {
    assert.deepEqual(manifest.skills, ["."]);
    for (const file of ["mcp_config.json", "hooks.json", "rules", "agents", "skills"]) {
      assert.equal(existsSync(join(root, file)), false, `${file} at the repository root would be loaded by Antigravity as part of the plugin`);
    }
  });
});

describe("root SKILL.md bodies stay within Antigravity's 24,000-byte preloaded limit", () => {
  for (const s of skills) {
    it(s, () => {
      const content = readFileSync(join(root, s, "SKILL.md"), "utf8");
      const match = content.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n([\s\S]*)$/);
      const bodyBytes = Buffer.byteLength(match ? match[1] : content, "utf8");
      assert.ok(bodyBytes <= 24000, `${s}/SKILL.md body is ${bodyBytes} bytes (> 24,000); move detail into references/`);
    });
  }
});
