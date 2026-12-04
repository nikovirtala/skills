// Checks that no skill depends on a plugin (PL-15): no file in a skill folder
// uses a plugin-only variable such as ${CLAUDE_PLUGIN_ROOT} or ${PLUGIN_ROOT},
// or names a skill with a plugin prefix such as nikovirtala:design-docs.
// Whether a skill names another skill only as a next step or an option (PL-3)
// is checked in review, not here.
// Run from the repository root with: node --test
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "node:test";
const root = join(import.meta.dirname, "..");
const skills = readdirSync(root, { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith(".") && existsSync(join(root, d.name, "SKILL.md")))
  .map((d) => d.name);
const { plugins } = JSON.parse(readFileSync(join(root, "plugins.json"), "utf8"));
const prefixes = [...new Set([...plugins.map((p) => p.name), "nikovirtala", "nikovirtala-skills"])];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const pluginVariable = /\$\{?(?:CLAUDE_)?PLUGIN_ROOT\b/;
const prefixedName = new RegExp(`(?<![\\w-])(?:${prefixes.map(esc).join("|")}):(?:${skills.map(esc).join("|")})(?![\\w-])`);

function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return e.name === "node_modules" ? [] : files(p);
    return e.isFile() ? [p] : [];
  });
}

for (const name of skills) {
  describe(name, () => {
    const lines = files(join(root, name)).flatMap((f) =>
      readFileSync(f, "utf8")
        .split("\n")
        .map((text, i) => ({ where: `${relative(root, f)}:${i + 1}`, text })),
    );
    it("uses no plugin-only variable", () => {
      const hits = lines.filter((l) => pluginVariable.test(l.text)).map((l) => l.where);
      assert.deepEqual(hits, [], `plugin-only variable in ${hits.join(", ")}; a skill must work installed alone`);
    });
    it("names no skill with a plugin prefix", () => {
      const hits = lines.filter((l) => prefixedName.test(l.text)).map((l) => `${l.where} (${l.text.match(prefixedName)[0]})`);
      assert.deepEqual(hits, [], `plugin-prefixed skill name in ${hits.join(", ")}; name the skill without a prefix`);
    });
  });
}
