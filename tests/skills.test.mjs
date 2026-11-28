// Checks every skill in this repository: a folder at the root with a SKILL.md
// whose front matter names the folder and says when to use the skill.
// Run from the repository root with: node --test

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

const root = join(import.meta.dirname, "..");
const skills = readdirSync(root, { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith(".") && existsSync(join(root, d.name, "SKILL.md")))
  .map((d) => d.name);

function frontMatter(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) return null;
  const out = {};
  for (const line of m[1].split("\n")) {
    const kv = line.match(/^([a-z_-]+):\s*(.*)$/);
    if (kv) out[kv[1]] = kv[2].replace(/^"(.*)"$/, "$1").replace(/\\"/g, '"');
  }
  return out;
}

it("finds at least one skill", () => {
  assert.ok(skills.length > 0);
});

for (const name of skills) {
  describe(name, () => {
    const text = readFileSync(join(root, name, "SKILL.md"), "utf8");
    const fm = frontMatter(text);

    it("starts with front matter", () => {
      assert.ok(fm, "SKILL.md must start with --- front matter ---");
    });

    it("names its own folder", () => {
      assert.equal(fm?.name, name);
      assert.match(name, /^[a-z0-9]+(-[a-z0-9]+)*$/, "use a lower-case, hyphenated name");
    });

    it("says when to use it, in at most 1024 characters", () => {
      assert.ok(fm?.description, "description is required");
      assert.ok(fm.description.length <= 1024, `description is ${fm.description.length} characters`);
    });

    it("is listed in the README", () => {
      const readme = readFileSync(join(root, "README.md"), "utf8");
      assert.ok(readme.includes(`\`${name}\``), `README.md should list \`${name}\``);
    });
  });
}
