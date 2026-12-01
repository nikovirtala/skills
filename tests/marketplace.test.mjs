// Checks the Claude Code plugin marketplace in .claude-plugin/marketplace.json:
// its one plugin is this repository, and it lists exactly the skill folders
// at the root, so a new skill cannot be left out of the plugin.
// Run from the repository root with: node --test

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { it } from "node:test";

const root = join(import.meta.dirname, "..");
const skills = readdirSync(root, { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith(".") && existsSync(join(root, d.name, "SKILL.md")))
  .map((d) => d.name)
  .sort();

const marketplace = JSON.parse(readFileSync(join(root, ".claude-plugin", "marketplace.json"), "utf8"));

it("names the marketplace and its owner", () => {
  assert.match(marketplace.name ?? "", /^[a-z0-9]+(-[a-z0-9]+)*$/, "use a lower-case, hyphenated name");
  assert.ok(marketplace.owner?.name, "owner.name is required");
});

it("has one plugin: this repository, without a plugin.json of its own", () => {
  assert.equal(marketplace.plugins?.length, 1);
  const [plugin] = marketplace.plugins;
  assert.match(plugin.name ?? "", /^[a-z0-9]+(-[a-z0-9]+)*$/, "use a lower-case, hyphenated name");
  assert.ok(plugin.description, "description is required");
  assert.equal(plugin.source, "./");
  assert.equal(plugin.strict, false);
});

it("lists every skill folder, and nothing else, in alphabetical order", () => {
  assert.deepEqual(
    marketplace.plugins[0].skills,
    skills.map((name) => `./${name}`),
    "update the skills in .claude-plugin/marketplace.json to match the skill folders",
  );
});
