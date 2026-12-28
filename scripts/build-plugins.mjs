// Builds the plugins from plugins.json.
// - node scripts/build-plugins.mjs rewrites the plugins array of
//   .claude-plugin/marketplace.json with one entry per plugin, plus the entry
//   with every skill, and the plugin folders plugins/<name>/ that the entries
//   point at: each holds only skills/<skill>, a relative link to the skill's
//   folder at the root (decision rn4cjdtg). It writes nothing else; the skill
//   folders stay as they are.
// - node scripts/build-plugins.mjs --powers <dir> writes each Kiro power to
//   <dir>/<name>/: its plugin.json and a byte-for-byte copy of each of its
//   skills under skills/<skill>/. .github/workflows/powers.yml publishes <dir>
//   to the powers branch (decision 4hcwpby4). Nothing for the powers is
//   written on main.
// Run from the repository root.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// The entry with every skill, named after the repository and the marketplace (decision 68tc737r).
export const EVERY_SKILL = { name: "nikovirtala-skills", description: "Every skill in nikovirtala/skills" };

export const MARKETPLACE = join(".claude-plugin", "marketplace.json");

// Where the plugin folders are written, one per marketplace entry. An entry's
// source is a folder of its own, never the repository root: Claude reads a
// plugin's .mcp.json and hooks from its source, and the root's .mcp.json holds
// the adr and issues servers of this repository's own setup (issue zp1fr9ky).
export const PLUGINS_DIR = "plugins";

// The entry has no skills field: Claude Code scans the folder's skills/. It has
// no version either, so Claude takes the commit of main as the version and an
// update arrives with every change to main.
function entry(name, description) {
  return { name, description, source: `./${PLUGINS_DIR}/${name}`, strict: false };
}

// The plugin name -> skills of every entry, the entry with every skill first.
export function pluginSkills(root) {
  const { plugins, standalone } = JSON.parse(readFileSync(join(root, "plugins.json"), "utf8"));
  const every = [...new Set([...plugins.flatMap((p) => p.skills), ...standalone])].sort();
  return { [EVERY_SKILL.name]: every, ...Object.fromEntries(plugins.map((p) => [p.name, p.skills])) };
}

// Returns the text marketplace.json must hold for the plugins.json in root.
export function buildMarketplace(root) {
  const { plugins } = JSON.parse(readFileSync(join(root, "plugins.json"), "utf8"));
  const marketplace = JSON.parse(readFileSync(join(root, MARKETPLACE), "utf8"));
  marketplace.plugins = [
    entry(EVERY_SKILL.name, EVERY_SKILL.description),
    // Kiro keywords are not copied: Claude Code's own keywords field is for discovery.
    ...plugins.map((p) => entry(p.name, p.description)),
  ];
  return JSON.stringify(marketplace, null, 2) + "\n";
}

// The Agent Plugins manifest of each Kiro power: plugin name -> plugin.json text.
export const POWER_SCHEMA = "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json";
export const AUTHOR = { name: "Niko Virtala", url: "https://github.com/nikovirtala" };
export const REPOSITORY = "https://github.com/nikovirtala/skills";
export function buildPowerManifests(root) {
  const { plugins } = JSON.parse(readFileSync(join(root, "plugins.json"), "utf8"));
  return Object.fromEntries(
    plugins.map((p) => {
      const manifest = {
        $schema: POWER_SCHEMA,
        name: p.name,
        version: p.version,
        description: p.description,
        author: AUTHOR,
        keywords: p.keywords,
        repository: REPOSITORY,
      };
      return [p.name, JSON.stringify(manifest, null, 2) + "\n"];
    }),
  );
}

// Writes each power to out/<name>/, replacing what was there.
export function buildPowers(root, out) {
  const { plugins } = JSON.parse(readFileSync(join(root, "plugins.json"), "utf8"));
  const manifests = buildPowerManifests(root);
  for (const p of plugins) {
    const dir = join(out, p.name);
    if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
    mkdirSync(join(dir, "skills"), { recursive: true });
    writeFileSync(join(dir, "plugin.json"), manifests[p.name]);
    for (const s of p.skills) cpSync(join(root, s), join(dir, "skills", s), { recursive: true, dereference: true });
  }
}

// Rewrites plugins/ so that it holds one folder per entry with a link to each of
// its skills. The links are relative, so they resolve in every clone, and Claude
// Code follows a link to elsewhere in the marketplace when it copies the plugin
// (https://code.claude.com/docs/en/plugins/host-marketplace.md#share-files-within-a-marketplace-with-symlinks).
export function buildPluginFolders(root) {
  const dir = join(root, PLUGINS_DIR);
  rmSync(dir, { recursive: true, force: true });
  for (const [name, skills] of Object.entries(pluginSkills(root))) {
    mkdirSync(join(dir, name, "skills"), { recursive: true });
    for (const s of skills) symlinkSync(join("..", "..", "..", s), join(dir, name, "skills", s), "dir");
  }
}

export function build(root) {
  writeFileSync(join(root, MARKETPLACE), buildMarketplace(root));
  buildPluginFolders(root);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf("--powers");
  if (i >= 0) {
    const out = process.argv[i + 1];
    if (!out) throw new Error("--powers needs a directory: node scripts/build-plugins.mjs --powers <dir>");
    buildPowers(process.cwd(), out);
    console.log(`wrote the powers to ${out}`);
  } else {
    build(process.cwd());
    console.log(`wrote ${MARKETPLACE}`);
  }
}
