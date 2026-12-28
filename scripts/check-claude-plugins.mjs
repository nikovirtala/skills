// Installs each plugin of the marketplace in this repository with the Claude Code
// CLI and checks what `claude plugin details` lists: the plugin's skills, 0 MCP
// servers and 0 hooks (PL-23, issue zp1fr9ky). It needs no sign-in and no secret:
// the CLI only reads the marketplace from the directory and copies each plugin
// into a plugin cache of its own. The marketplace and the cache live in a
// temporary folder, so the user's own Claude Code setup is not touched.
// Run from the repository root with `claude` on the PATH:
//   node scripts/check-claude-plugins.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { pluginSkills } from "./build-plugins.mjs";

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

export function check(root) {
  const marketplace = JSON.parse(readFileSync(join(root, ".claude-plugin", "marketplace.json"), "utf8"));
  const expected = pluginSkills(root);
  const config = mkdtempSync(join(tmpdir(), "claude-plugins-"));
  const env = { ...process.env, CLAUDE_CONFIG_DIR: config };
  const claude = (...args) => execFileSync("claude", args, { cwd: root, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const problems = [];
  try {
    console.log(`Claude Code ${claude("--version").trim()}`);
    claude("plugin", "marketplace", "add", root);
    for (const e of marketplace.plugins) {
      claude("plugin", "install", `${e.name}@${marketplace.name}`);
      const details = claude("plugin", "details", e.name);
      console.log(details.split("\n").filter((l) => /^\s*(Skills|Agents|Hooks|MCP servers|LSP servers) \(/.test(l)).join("\n"));
      const got = parseDetails(details);
      const want = [...(expected[e.name] ?? [])].sort();
      if (JSON.stringify(got.skills) !== JSON.stringify(want)) problems.push(`${e.name}: skills ${got.skills.join(", ")}; expected ${want.join(", ")}`);
      if (got.mcp !== 0) problems.push(`${e.name}: ${got.mcp} MCP servers; expected 0`);
      if (got.hooks !== 0) problems.push(`${e.name}: ${got.hooks} hooks; expected 0`);
    }
  } finally {
    rmSync(config, { recursive: true, force: true });
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = check(process.cwd());
  if (problems.length) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
  console.log("Every plugin lists its skills, 0 MCP servers and 0 hooks.");
}
