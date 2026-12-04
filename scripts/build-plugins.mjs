// Builds the Claude marketplace from plugins.json: rewrites the plugins array of
// .claude-plugin/marketplace.json with one entry per plugin, plus the entry with
// every skill. Writes nothing else; the skill folders stay as they are.
// Run from the repository root with: node scripts/build-plugins.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// The entry with every skill. Phase 3 of the plugins plan renames it to nikovirtala-skills.
export const EVERY_SKILL = { name: "nikovirtala", description: "Every skill in nikovirtala/skills" };

export const MARKETPLACE = join(".claude-plugin", "marketplace.json");

function entry(name, description, skills) {
  return { name, description, source: "./", strict: false, skills: skills.map((s) => `./${s}`) };
}

// Returns the text marketplace.json must hold for the plugins.json in root.
export function buildMarketplace(root) {
  const { plugins, standalone } = JSON.parse(readFileSync(join(root, "plugins.json"), "utf8"));
  const marketplace = JSON.parse(readFileSync(join(root, MARKETPLACE), "utf8"));
  const every = [...new Set([...plugins.flatMap((p) => p.skills), ...standalone])].sort();
  marketplace.plugins = [
    entry(EVERY_SKILL.name, EVERY_SKILL.description, every),
    // Kiro keywords are not copied: Claude Code's own keywords field is for discovery.
    ...plugins.map((p) => entry(p.name, p.description, p.skills)),
  ];
  return JSON.stringify(marketplace, null, 2) + "\n";
}

export function build(root) {
  writeFileSync(join(root, MARKETPLACE), buildMarketplace(root));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  build(process.cwd());
  console.log(`wrote ${MARKETPLACE}`);
}
