// Builds the plugins from plugins.json.
// - node scripts/build-plugins.mjs rewrites the plugins array of
//   .claude-plugin/marketplace.json with one entry per plugin, plus the entry
//   with every skill, and writes .antigravity-plugin/plugin.json for installing
//   the repository root with agy plugin install (decision hmzseaad). It writes
//   nothing else; the skill folders stay as they are.
//   Each marketplace entry's source is a git-subdir source: the folder of that
//   name on the claude-plugins branch (decision mrxaqsv2).
// - node scripts/build-plugins.mjs --claude <dir> writes each Claude plugin to
//   <dir>/<name>/: .claude-plugin/plugin.json and a byte-for-byte copy of each
//   of its skills under skills/<skill>/, without what isLeftOut says.
//   .github/workflows/claude-plugins.yml
//   publishes <dir> to the claude-plugins branch. Nothing for the plugins is
//   written on main: no copies and no symlinks.
// - node scripts/build-plugins.mjs --powers <dir> writes each Kiro power to
//   <dir>/<name>/: its plugin.json and a byte-for-byte copy of each of its
//   skills under skills/<skill>/. .github/workflows/powers.yml publishes <dir>
//   to the powers branch (decision 4hcwpby4). Nothing for the powers is
//   written on main.
// Run from the repository root.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

// The entry with every skill, named after the repository and the marketplace (decision 68tc737r).
export const EVERY_SKILL = { name: "nikovirtala-skills", description: "Every skill in nikovirtala/skills" };

export const MARKETPLACE = join(".claude-plugin", "marketplace.json");
export const ANTIGRAVITY_MANIFEST = join(".antigravity-plugin", "plugin.json");
export const ANTIGRAVITY_SCHEMA = "https://antigravity.google/schemas/v1/plugin.json";

// Where the Claude plugins are published. The https URL is written in full: the
// Claude app rejects the owner/repo shorthand in a source
// (https://github.com/anthropics/claude-code/issues/91933).
export const CLAUDE_REPO_URL = "https://github.com/nikovirtala/skills.git";
export const CLAUDE_BRANCH = "claude-plugins";

// An entry's source is a folder of its own on the claude-plugins branch, never
// the repository root: Claude reads a plugin's .mcp.json and hooks from its
// source, and the root's .mcp.json holds the adr and issues servers of this
// repository's own setup (issue zp1fr9ky). The entry has no skills field, because
// Claude Code scans the folder's skills/, and no version: the version is in the
// folder's plugin.json.
export function claudeSource(name) {
  return { source: "git-subdir", url: CLAUDE_REPO_URL, path: name, ref: CLAUDE_BRANCH };
}
function entry(name, description) {
  return { name, description, source: claudeSource(name), strict: false };
}

// The Claude plugins, the one with every skill first: { name, description, skills }.
export function claudePlugins(root) {
  const { plugins, standalone } = JSON.parse(readFileSync(join(root, "plugins.json"), "utf8"));
  const every = [...new Set([...plugins.flatMap((p) => p.skills), ...standalone])].sort();
  return [
    { ...EVERY_SKILL, skills: every },
    ...plugins.map((p) => ({ name: p.name, description: p.description, skills: p.skills })),
  ];
}

// The plugin name -> skills of every entry.
export function pluginSkills(root) {
  return Object.fromEntries(claudePlugins(root).map((p) => [p.name, p.skills]));
}

// Returns the text marketplace.json must hold for the plugins.json in root.
export function buildMarketplace(root) {
  const marketplace = JSON.parse(readFileSync(join(root, MARKETPLACE), "utf8"));
  // Kiro keywords are not copied: Claude Code's own keywords field is for discovery.
  marketplace.plugins = claudePlugins(root).map((p) => entry(p.name, p.description));
  return JSON.stringify(marketplace, null, 2) + "\n";
}

// Every file under dir as sorted relative paths, with forward slashes.
function filesUnder(dir, base = dir) {
  return readdirSync(dir, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? filesUnder(join(dir, e.name), base) : [join(dir, e.name).slice(base.length + 1).split("\\").join("/")]))
    .sort();
}

// The version of a built Claude plugin: the first 12 digits of a hash of its
// manifest without the version and of every file of its skills, so it changes
// when the plugin's content does and not when only the commit does. A manifest
// with no version is read as the commit of the branch, and one with the commit
// of main written into it changes with every build; both tried with Claude Code
// 2.1.358 (decision mrxaqsv2).
export function claudeVersion(manifestWithoutVersion, skillsDir) {
  const h = createHash("sha256").update(JSON.stringify(manifestWithoutVersion)).update("\0");
  for (const f of filesUnder(skillsDir)) h.update(f).update("\0").update(readFileSync(join(skillsDir, f))).update("\0");
  return h.digest("hex").slice(0, 12);
}

// What a Claude plugin leaves out of a skill's folder: the one rule, used by the
// build and by the CI check that compares every file with the root folder. rel is
// the path inside the skill's folder, with forward slashes.
// - evals/: the cases and ledger that only work on the skill needs; the skill's
//   own packaging leaves them out too (writing-skills/references/keeping.md). The
//   Claude app counts every SKILL.md in a plugin as a skill, at any depth, and skips
//   the plugin when two have the same name. writing-skills' evals/ holds five, two
//   of them named release-notes, so the app skipped every plugin that held it:
//   "Duplicate skill name 'release-notes' found in ..." (issue bg31etr0).
// - *.test.mjs and scripts/fixtures/: the tests of the skills' scripts, run from
//   the root of this repository, and the fixtures only they read. Nothing that a
//   person who uses a skill runs needs them.
export function isLeftOut(rel) {
  return /^evals(\/|$)/.test(rel) || /\.test\.mjs$/.test(rel) || /^scripts\/fixtures(\/|$)/.test(rel);
}

// Writes each Claude plugin to out/<name>/, replacing what was there. The
// manifest is what the Claude app asks for when a plugin has none of its own
// (https://github.com/anthropics/claude-code/issues/91933).
export function buildClaudePlugins(root, out) {
  for (const p of claudePlugins(root)) {
    const dir = join(out, p.name);
    if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
    mkdirSync(join(dir, "skills"), { recursive: true });
    for (const s of p.skills) {
      cpSync(join(root, s), join(dir, "skills", s), {
        recursive: true,
        dereference: true,
        filter: (src) => !isLeftOut(relative(join(root, s), src).split("\\").join("/")),
      });
    }
    const manifest = { name: p.name, description: p.description, author: AUTHOR, repository: REPOSITORY };
    const version = claudeVersion(manifest, join(dir, "skills"));
    const { name, ...rest } = manifest;
    mkdirSync(join(dir, ".claude-plugin"), { recursive: true });
    writeFileSync(join(dir, ".claude-plugin", "plugin.json"), JSON.stringify({ name, version, ...rest }, null, 2) + "\n");
  }
}

// Writes out/.claude-plugin/marketplace.json for plugins built into out: the
// entries of marketplace.json with each source the plugin's folder in out, for a
// check that installs the plugins as built, before they are published.
export function buildLocalMarketplace(root, out) {
  const marketplace = JSON.parse(buildMarketplace(root));
  for (const e of marketplace.plugins) e.source = `./${e.name}`;
  mkdirSync(join(out, ".claude-plugin"), { recursive: true });
  writeFileSync(join(out, MARKETPLACE), JSON.stringify(marketplace, null, 2) + "\n");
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

// Returns the text .antigravity-plugin/plugin.json must hold for the repository
// at root. Uses the native Antigravity schema (not agent-plugins.org) so the
// `skills` field points Antigravity at the root skill folders without copying
// or symlinking them on main (decision hmzseaad).
export function buildAntigravityManifest(root) {
  const marketplace = JSON.parse(readFileSync(join(root, MARKETPLACE), "utf8"));
  const manifest = {
    $schema: ANTIGRAVITY_SCHEMA,
    name: EVERY_SKILL.name,
    displayName: "Niko Virtala Skills",
    version: "1.0.0",
    description: marketplace.metadata.description,
    author: AUTHOR,
    repository: REPOSITORY,
    skills: ["."],
  };
  return JSON.stringify(manifest, null, 2) + "\n";
}

export function build(root) {
  writeFileSync(join(root, MARKETPLACE), buildMarketplace(root));
  const antigravityPath = join(root, ANTIGRAVITY_MANIFEST);
  mkdirSync(dirname(antigravityPath), { recursive: true });
  writeFileSync(antigravityPath, buildAntigravityManifest(root));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const c = process.argv.indexOf("--claude");
  const i = process.argv.indexOf("--powers");
  if (c >= 0) {
    const out = process.argv[c + 1];
    if (!out) throw new Error("--claude needs a directory: node scripts/build-plugins.mjs --claude <dir>");
    buildClaudePlugins(process.cwd(), out);
    console.log(`wrote the Claude plugins to ${out}`);
  } else if (i >= 0) {
    const out = process.argv[i + 1];
    if (!out) throw new Error("--powers needs a directory: node scripts/build-plugins.mjs --powers <dir>");
    buildPowers(process.cwd(), out);
    console.log(`wrote the powers to ${out}`);
  } else {
    build(process.cwd());
    console.log(`wrote ${MARKETPLACE} and ${ANTIGRAVITY_MANIFEST}`);
  }
}
