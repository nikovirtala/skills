// Checks the README's starting AGENTS.md tables (PL-20, PL-21): each plugin in
// plugins.json has a "### <plugin>" section whose table lists exactly the
// plugin's skills, each with its path and a "Use when" line. The wording of the
// lines is written by hand and not checked.
// Run from the repository root with: node --test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
const root = join(import.meta.dirname, "..");
const readme = readFileSync(join(root, "README.md"), "utf8").split("\n");
const { plugins } = JSON.parse(readFileSync(join(root, "plugins.json"), "utf8"));

// The rows of the first table under the "### <name>" heading, before the next heading.
function table(name) {
  const start = readme.findIndex((l) => l.trim() === `### ${name}`);
  if (start < 0) return null;
  const rows = [];
  let fenced = false;
  for (const line of readme.slice(start + 1)) {
    if (/^```/.test(line)) fenced = !fenced;
    if (!fenced && /^#{1,3} /.test(line)) break;
    const cells = line.match(/^\|(.*)\|\s*$/)?.[1].split("|").map((c) => c.trim());
    if (cells && cells[0] !== "Skill" && !/^-+$/.test(cells[0])) rows.push(cells);
    else if (rows.length && !cells) break;
  }
  return rows;
}

describe("PL-20, PL-21: one starting AGENTS.md table per plugin, listing exactly its skills", () => {
  for (const p of plugins) {
    describe(p.name, () => {
      const rows = table(p.name);
      it("has a section with a table", () => {
        assert.ok(rows?.length, `the README has no "### ${p.name}" section with a table`);
      });
      it("lists exactly the plugin's skills", () => {
        assert.deepEqual(
          (rows ?? []).map((r) => r[0]).sort(),
          [...p.skills].sort(),
          `the ${p.name} table in the README does not list exactly the skills of ${p.name} in plugins.json`,
        );
      });
      it("gives each skill its path and a Use when line", () => {
        for (const [skill, path, use] of rows ?? []) {
          assert.equal(path, `\`${skill}/SKILL.md\``, `${skill}'s path in the ${p.name} table`);
          assert.ok(use, `${skill} has no Use when line in the ${p.name} table`);
        }
      });
    });
  }
});

describe("PL-13: the README says how to install each plugin in Claude and in Kiro", () => {
  const text = readme.join("\n");
  for (const p of plugins) {
    it(p.name, () => {
      assert.ok(text.includes(`/plugin install ${p.name}@nikovirtala-skills`), `the README has no Claude install line for ${p.name}`);
      assert.ok(text.includes(`https://github.com/nikovirtala/skills/tree/powers/${p.name}`), `the README has no Kiro install URL for ${p.name}`);
    });
  }
});
