// Tests that writing-skills meets its own rules: the design requirements on
// its own SKILL.md, references, scripts and cases. Run from the repository
// root with: node --test

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { checkSkill, opensWithTrigger, tokensOf } from "./check-skill.mjs";
import { listFiles, readSkill } from "./skill.mjs";

const ROOT = join(import.meta.dirname, "..");
const skill = readSkill(ROOT);
const files = listFiles(ROOT);

it("SC-1: the SKILL.md body stays under 5,000 tokens, counted as characters / 4", () => {
  assert.ok(tokensOf(skill.body) < 5000, `${tokensOf(skill.body)} tokens`);
});

it("SC-2: writing-skills passes its own checker with no errors", () => {
  assert.deepEqual(checkSkill(ROOT).findings.filter((f) => f.level === "error"), []);
});

it("SC-3: every reference over 100 lines opens with a table of contents", () => {
  const refs = files.filter((f) => /^(references|agents)\/.*\.md$/.test(f));
  for (const f of refs) {
    const text = readFileSync(join(ROOT, f), "utf8");
    if (text.split("\n").length > 100) assert.match(text.split("\n").slice(0, 20).join("\n"), /^## Contents$/m, `${f} has no contents`);
  }
  assert.ok(!checkSkill(ROOT).findings.some((x) => x.check === "references"));
});

it("SC-4: SKILL.md names each reference with the condition for reading it", () => {
  const rows = new Map([...skill.body.matchAll(/^\| `([^`]+)` \| ([^|]+) \|$/gm)].map((m) => [m[1], m[2].trim()]));
  for (const f of files.filter((x) => /^(references|agents)\/.*\.md$/.test(x))) {
    assert.ok(rows.has(f), `SKILL.md doesn't name ${f}`);
    assert.ok(rows.get(f).length > 10, `${f} has no condition for reading it`);
  }
});

it("proving.md's by-hand claude plugin eval runs use the model and judge the freeze records", () => {
  const proving = readFileSync(join(ROOT, "references", "proving.md"), "utf8");
  const freeze = proving.match(/^node .*--freeze <ws>\/iteration-N (.*)$/m)[1];
  assert.match(freeze, /--model <model> --judge-model <judge>/);
  const lines = proving.split("\n").filter((l) => l.startsWith("claude plugin eval "));
  assert.equal(lines.length, 2);
  for (const l of lines) assert.match(l, / --model <model> --judge-model <judge> /, l);
  assert.match(proving, /the freeze and both `claude plugin eval` calls must name the same judge/);
});

describe("SC-12 and SC-13: writing-skills' own description", () => {
  it("opens with the condition for using it, and lists no steps", () => {
    const d = skill.fields.description;
    assert.ok(opensWithTrigger(d), d);
    assert.doesNotMatch(d, /\b(scope|find the gap|write the delta|prove it|route it|keep it)\b/i, "the stages are the workflow; they stay out of the description");
  });
});

it("SC-46: the scripts are Node .mjs files that use only Node's standard library", () => {
  const code = files.filter((f) => /^(scripts|eval-viewer)\//.test(f) && /\.(py|js|cjs|ts|sh|mjs)$/.test(f));
  assert.deepEqual(code.filter((f) => !f.endsWith(".mjs")), [], "every script is .mjs");
  for (const f of code) {
    for (const m of readFileSync(join(ROOT, f), "utf8").matchAll(/^import .* from "([^"]+)";$/gm)) {
      assert.ok(m[1].startsWith("node:") || m[1].startsWith("./") || m[1].startsWith("../"), `${f} imports ${m[1]}`);
    }
  }
});

describe("SC-39: each of writing-skills' own cases has an assertion from its expected outcome", () => {
  const evals = join(ROOT, "evals");
  const cases = readdirSync(evals, { withFileTypes: true }).filter((e) => e.isDirectory() && e.name !== "held-out" && e.name !== "results");
  it("has the cases the design names, and at least five", () => {
    const names = cases.map((c) => c.name);
    for (const n of ["turn-conversation-into-skill", "skill-never-triggers", "still-needed-on-new-model", "asks-for-targets"]) assert.ok(names.includes(n), n);
    assert.ok(names.length >= 5);
  });
  for (const c of cases) {
    it(c.name, () => {
      const graders = readdirSync(join(evals, c.name, "graders")).filter((g) => g !== "skill-fired.md");
      assert.ok(graders.length >= 1, `${c.name} has no guard assertion`);
      assert.ok(graders.every((g) => /^sc-\d+/.test(g)), "each guard is named after the requirement it proves");
    });
  }
  it("grants its cases Write, Edit and Bash(node *), and each case asks for them", () => {
    const scope = JSON.parse(readFileSync(join(evals, "scope.json"), "utf8"));
    assert.deepEqual(scope.tools, ["Write", "Edit", "Bash(node *)"]);
    for (const c of cases) {
      const tools = readFileSync(join(evals, c.name, "prompt.md"), "utf8").match(/^allowed_tools: \[(.*)\]$/m)[1].split(", ");
      for (const t of ["Write", "Edit", "Bash"]) assert.ok(tools.includes(t), `${c.name} doesn't ask for ${t}`);
    }
  });
  it("passes no guard on a proposal alone where the case should leave files or run a script", () => {
    for (const c of cases) {
      for (const g of readdirSync(join(evals, c.name, "graders"))) {
        assert.doesNotMatch(readFileSync(join(evals, c.name, "graders", g), "utf8"), /\bor propos/, `${c.name}/${g}`);
      }
    }
    const kinds = (c) => readdirSync(join(evals, c, "graders")).map((g) => [g, readFileSync(join(evals, c, "graders", g), "utf8").match(/^type: (\S+)$/m)[1]]);
    assert.deepEqual(kinds("turn-conversation-into-skill").filter(([g]) => g.startsWith("sc-9") || g.startsWith("sc-39")).map(([, t]) => t).sort(), ["file_exists", "tool_order", "tool_order"]);
    assert.ok(kinds("baseline-passes-every-case").some(([g, t]) => g.startsWith("sc-10") && t === "tool_used"));
    assert.ok(kinds("drafting-uses-smoke-runs").some(([g, t]) => g.startsWith("sc-54") && t === "tool_used"));
    assert.ok(kinds("existing-evals-json").filter(([g, t]) => g.startsWith("sc-38") && t === "tool_used").length === 2);
    assert.ok(kinds("still-needed-on-new-model").some(([g, t]) => g.startsWith("sc-45") && t === "tool_used"));
    assert.ok(kinds("skill-never-triggers").some(([g, t]) => g.startsWith("sc-28") && t === "tool_used"));
  });
  it("is general-purpose: no target models", () => {
    const scope = JSON.parse(readFileSync(join(evals, "scope.json"), "utf8"));
    assert.deepEqual(scope.targets.models, []);
  });
  it("has no ledger entries yet: its first proof is the owner's", () => {
    assert.ok(!files.includes("evals/ledger.jsonl"));
  });
});
