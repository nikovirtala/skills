// Builds the Claude plugins as CI publishes them, installs each from the build
// with the Claude Code CLI and checks, for every plugin (PL-23, issue zp1fr9ky):
// - `claude plugin details` lists the plugin's skills, 0 MCP servers and 0 hooks;
// - the installed copy holds no link and no file at its top that Claude Code
//   would read as a component other than skills (.mcp.json, hooks, agents, ...);
// - every file of every skill, nested ones included, is the same bytes as in
//   the skill's folder at the root, with no file missing and none extra, except
//   what isLeftOut in build-plugins.mjs says a plugin leaves out;
// - no SKILL.md is anywhere but at skills/<skill>/SKILL.md: the Claude app counts
//   every SKILL.md in a plugin as a skill, at any depth, and skips the plugin when
//   two have the same name (issue bg31etr0). And no .claude-plugin folder or other
//   manifest is below the plugin's root, which other projects report claude.ai refuses.
// It needs no sign-in and no secret. The marketplace and the plugin cache live
// in a temporary folder, so the user's own Claude Code setup is not touched.
// Run from the repository root with `claude` on the PATH:
//   node scripts/check-claude-plugins.mjs
import { execFileSync } from "node:child_process";
import { lstatSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildClaudePlugins, buildLocalMarketplace, claudePlugins, isLeftOut, MARKETPLACE } from "./build-plugins.mjs";

// The numbers and names `claude plugin details` prints, as { skills: [...], mcp: n, hooks: n }.
export function parseDetails(text) {
  const line = (label) => text.split("\n").find((l) => l.trim().startsWith(`${label} (`));
  const count = (label) => Number(line(label)?.match(/\((\d+)\)/)?.[1] ?? NaN);
  const names = (label) => {
    const l = line(label);
    return l ? l.trim().replace(/^[^)]*\)\s*/, "").replace(/\s*\(.*$/, "").split(/,\s*/).filter(Boolean).sort() : [];
  };
  return { skills: names("Skills"), skillCount: count("Skills"), mcp: count("MCP servers"), hooks: count("Hooks") };
}

// Every entry under dir, as relative path -> "file", "dir" or "link", without following links.
export function listTree(dir, base = dir, out = {}) {
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    const rel = p.slice(base.length + 1).split("\\").join("/");
    const st = lstatSync(p);
    out[rel] = st.isSymbolicLink() ? "link" : st.isDirectory() ? "dir" : "file";
    if (out[rel] === "dir") listTree(p, base, out);
  }
  return out;
}

// What is where it must not be in a built or installed plugin folder:
// - a SKILL.md that is not skills/<skill>/SKILL.md. The Claude app counts every SKILL.md
//   in a plugin as a skill, at any depth, so a nested one is a skill that nobody wrote
//   for the plugin, and two with the same name make the app skip the whole plugin
//   ("Duplicate skill name 'release-notes' found in ...", under Manage marketplaces).
// - a .claude-plugin folder below the root, and a plugin.json or marketplace.json
//   anywhere else: claude.ai is reported to refuse a manifest below a plugin's root
//   (https://github.com/cadreapp/cadre_marketplace/pull/49), not seen in this repository.
export function layoutProblems(dir) {
  const problems = [];
  for (const rel of Object.keys(listTree(dir))) {
    const name = rel.split("/").pop();
    if (name.toLowerCase() === "skill.md" && !/^skills\/[^/]+\/SKILL\.md$/.test(rel)) problems.push(`${rel} is a SKILL.md outside skills/<skill>/SKILL.md`);
    if (name === ".claude-plugin" && rel !== ".claude-plugin") problems.push(`${rel} is a .claude-plugin folder below the root`);
    if ((name === "plugin.json" || name === "marketplace.json") && rel !== ".claude-plugin/plugin.json") problems.push(`${rel} is a manifest outside .claude-plugin/plugin.json`);
  }
  return problems;
}

// What differs between a skill's folder at the root and its copy: a link, a missing
// or extra file, and a file with other bytes. Empty when the copy is the same, but
// for what leftOut(rel) says is left out of the copy.
export function compareTrees(want, got, leftOut = isLeftOut) {
  const problems = [];
  const w = Object.fromEntries(Object.entries(listTree(want)).filter(([rel]) => !leftOut(rel)));
  const g = listTree(got);
  for (const [rel, kind] of Object.entries(g)) if (kind === "link") problems.push(`${rel} is a link`);
  for (const [rel, kind] of Object.entries(w)) {
    if (!(rel in g)) problems.push(`${rel} is missing`);
    else if (kind === "file" && g[rel] === "file" && !readFileSync(join(want, rel)).equals(readFileSync(join(got, rel)))) problems.push(`${rel} differs`);
    else if (kind !== g[rel] && g[rel] !== "link") problems.push(`${rel} is a ${g[rel]}, not a ${kind}`);
  }
  for (const rel of Object.keys(g)) if (!(rel in w)) problems.push(`${rel} is extra`);
  return problems;
}

const COMPONENTS = [".mcp.json", ".lsp.json", ".claude", ".kiro", "hooks", "agents", "commands", "bin", "settings.json", "monitors", "output-styles"];

export function check(root) {
  const tmp = mkdtempSync(join(tmpdir(), "claude-plugins-"));
  const config = join(tmp, "config");
  const built = join(tmp, "built");
  const env = { ...process.env, CLAUDE_CONFIG_DIR: config };
  const claude = (...args) => execFileSync("claude", args, { cwd: tmp, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const problems = [];
  try {
    console.log(`Claude Code ${claude("--version").trim()}`);
    buildClaudePlugins(root, built);
    buildLocalMarketplace(root, built);
    const marketplace = JSON.parse(readFileSync(join(built, MARKETPLACE), "utf8"));
    claude("plugin", "marketplace", "add", built);
    for (const p of claudePlugins(root)) {
      const id = `${p.name}@${marketplace.name}`;
      claude("plugin", "install", id);
      const details = claude("plugin", "details", p.name);
      console.log(details.split("\n").filter((l) => /^\s*(Skills|Agents|Hooks|MCP servers|LSP servers) \(/.test(l)).join("\n"));
      const got = parseDetails(details);
      const want = [...p.skills].sort();
      if (JSON.stringify(got.skills) !== JSON.stringify(want)) problems.push(`${p.name}: skills ${got.skills.join(", ")}; expected ${want.join(", ")}`);
      if (got.mcp !== 0) problems.push(`${p.name}: ${got.mcp} MCP servers; expected 0`);
      if (got.hooks !== 0) problems.push(`${p.name}: ${got.hooks} hooks; expected 0`);
      const installed = JSON.parse(readFileSync(join(config, "plugins", "installed_plugins.json"), "utf8")).plugins[id][0].installPath;
      for (const [rel, kind] of Object.entries(listTree(built + "/" + p.name))) if (kind === "link") problems.push(`${p.name}: ${rel} in the build is a link`);
      for (const name of readdirSync(installed)) if (COMPONENTS.includes(name)) problems.push(`${p.name}: the installed plugin has ${name}`);
      for (const m of layoutProblems(join(built, p.name))) problems.push(`${p.name}: the build has ${m}`);
      for (const m of layoutProblems(installed)) problems.push(`${p.name}: the installed plugin has ${m}`);
      for (const s of p.skills) for (const m of compareTrees(join(root, s), join(installed, "skills", s))) problems.push(`${p.name}: skills/${s}/${m}`);
      const extra = readdirSync(join(installed, "skills")).filter((s) => !p.skills.includes(s));
      if (extra.length) problems.push(`${p.name}: extra skills ${extra.join(", ")}`);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = check(process.cwd());
  if (problems.length) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
  console.log("Every plugin lists its skills, 0 MCP servers and 0 hooks, and every file of every skill is the root folder's but for what a plugin leaves out.");
}
