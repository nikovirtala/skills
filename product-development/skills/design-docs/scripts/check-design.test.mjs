// Tests for check-design.mjs. Run from the repository root with: node --test

import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { checkDesign, findRefs, itemsOf, parseDesign, questionsOf, requirementsOf, sectionOf } from "./check-design.mjs";

const GOOD = `# Design document: Event-sourced issue tracker in git

Status: draft.

## Context and scope

Issues live in a hosted tracker today.

## Why a design doc

Where status lives is contested.

## Goals and non-goals

Goals:

- Issues travel with the code.

Non-goals:

- A web UI.

## Overview

One file per event. The weakest part is merging two branches' events.

## Detailed design

Events are folded in timestamp order.

\`\`\`text
## Not a section: this is inside a code block
\`\`\`

## Requirements

- **IT-1** The fold MUST give the same state on every clone.
- **IT-2** The CLI SHOULD print JSON with --json.
- **IT-3** Withdrawn: superseded by IT-2.

## Worked examples

Two events with the same timestamp. Expected: the one with the lower id first.

## Alternatives considered

- **Do nothing.** Keep the hosted tracker.
- **One file per issue.** Merges conflict on every edit.

## Cross-cutting concerns

No personal data in events.

## Open questions

- **Q-1** Who may close an issue? Niko decides.
`;

const codes = (text, opts) => checkDesign(text, opts).findings.map((f) => `${f.level} ${f.check}`);

describe("sectionOf", () => {
  it("knows the ten sections by name and their other names, in any case", () => {
    assert.equal(sectionOf("Context and scope"), "Context and scope");
    assert.equal(sectionOf("context"), "Context and scope");
    assert.equal(sectionOf("Alternatives"), "Alternatives considered");
    assert.equal(sectionOf("Cross-cutting concerns"), "Cross-cutting concerns");
    assert.equal(sectionOf("Sources"), null);
  });
});

describe("parseDesign", () => {
  it("reads the title and the sections, and skips headings inside code", () => {
    const d = parseDesign(GOOD);
    assert.equal(d.title, "Design document: Event-sourced issue tracker in git");
    assert.equal(d.sections.length, 10);
    assert.ok(d.sections.every((s) => s.name !== null));
  });
});

describe("itemsOf", () => {
  it("reads list items with their continuation lines, and table rows below the header", () => {
    const d = parseDesign("# T\n\n## Requirements\n\n- **A-1** X MUST\n  go on.\n\n| Id | Text |\n| --- | --- |\n| A-2 | Y MAY |\n");
    const items = itemsOf(d.sections[0]);
    assert.deepEqual(
      items.map((i) => [i.kind, i.text]),
      [
        ["list", "**A-1** X MUST go on."],
        ["row", "A-2 Y MAY"],
      ],
    );
  });
});

describe("requirementsOf and questionsOf", () => {
  it("reads each requirement's id, level and withdrawal", () => {
    const reqs = requirementsOf(parseDesign(GOOD));
    assert.deepEqual(
      reqs.map((r) => [r.id, r.level, r.withdrawn]),
      [
        ["IT-1", "MUST", false],
        ["IT-2", "SHOULD", false],
        ["IT-3", null, true],
      ],
    );
  });

  it("reads each open question's id", () => {
    assert.deepEqual(
      questionsOf(parseDesign(GOOD)).map((q) => q.id),
      ["Q-1"],
    );
  });
});

describe("checkDesign", () => {
  it("finds nothing in a design that follows the skill", () => {
    assert.deepEqual(checkDesign(GOOD).findings, []);
  });

  it("refuses a title that doesn't start with Design document:", () => {
    assert.deepEqual(codes(GOOD.replace("# Design document: ", "# ")), ["error title"]);
  });

  it("refuses a missing section and one out of order", () => {
    const missing = GOOD.replace("## Cross-cutting concerns\n\nNo personal data in events.\n", "");
    assert.deepEqual(codes(missing), ["error sections"]);
    const swapped = GOOD.replace("## Overview", "## Tmp").replace("## Why a design doc", "## Overview").replace("## Tmp", "## Why a design doc");
    assert.ok(codes(swapped).includes("error sections"));
  });

  it("asks a mini design for its five sections only", () => {
    const mini = `# Design document: Retry budget\n\nA mini design.\n\n## Context\n\nx\n\n## Goals and non-goals\n\nNon-goals: none.\n\n## Design\n\nx\n\n## Requirements\n\n- **RB-1** It MUST stop after 3 tries.\n\n## Alternatives\n\n- Do nothing.\n- Retry forever.\n`;
    assert.deepEqual(checkDesign(mini).findings, []);
  });

  it("refuses a requirement without an id, without a level, or with an id used twice", () => {
    const text = GOOD.replace("- **IT-2** The CLI SHOULD", "- **IT-1** The CLI SHOULD")
      .replace("- **IT-3** Withdrawn: superseded by IT-2.", "- **R4** Configs MUST pin.\n- **IT-4** The fold is fast.");
    const msgs = checkDesign(text).findings.map((f) => f.message);
    assert.ok(msgs.some((m) => m.includes("IT-1 is used twice")));
    assert.ok(msgs.some((m) => m.includes('"R4" is not an id')));
    assert.ok(msgs.some((m) => m.includes("IT-4 has no MUST, SHOULD or MAY")));
  });

  it("warns about two requirements on one line", () => {
    const text = GOOD.replace("on every clone.", "on every clone, and MUST NOT read the network.");
    assert.deepEqual(codes(text), ["warning requirements"]);
  });

  it("refuses an open question without an id", () => {
    assert.deepEqual(codes(GOOD.replace("- **Q-1** Who", "- Who")), ["error questions"]);
  });

  it("refuses fewer than two alternatives, and alternatives without doing nothing", () => {
    assert.deepEqual(codes(GOOD.replace("- **Do nothing.** Keep the hosted tracker.\n", "")), [
      "error alternatives",
      "error alternatives",
    ]);
    assert.deepEqual(codes(GOOD.replace("- **Do nothing.** Keep the hosted tracker.", "- **A database.** Rows.")), [
      "error alternatives",
    ]);
  });

  it("counts alternatives written as paragraphs with a bold lead", () => {
    const alts = "**Do nothing.** Keep the hosted tracker. Rejected: it is the problem.\n\n**One file per issue.** Rejected: merges conflict.\n";
    const text = GOOD.replace(/- \*\*Do nothing\.\*\*[^\n]*\n- \*\*One file per issue\.\*\*[^\n]*\n/, alts);
    assert.notEqual(text, GOOD);
    assert.deepEqual(codes(text), []);
    assert.deepEqual(codes(text.replace("**One file per issue.** Rejected: merges conflict.\n", "")), ["error alternatives"]);
  });
  it("warns about examples without a result, an overview without its weakest part, and missing non-goals", () => {
    const text = GOOD.replace("Expected: the", "Then the")
      .replace("The weakest part is merging", "Then merging")
      .replace("Non-goals:\n\n- A web UI.\n", "");
    assert.deepEqual(codes(text).sort(), ["warning examples", "warning goals", "warning overview"]);
  });

  it("warns about a plan inside the design", () => {
    const text = GOOD.replace("## Cross-cutting concerns", "## Roadmap\n\nShip by end of Q3 2027.\n\n## Cross-cutting concerns");
    assert.deepEqual(codes(text), ["warning plan", "warning plan"]);
  });

  it("warns about a design longer than ten pages", () => {
    const text = GOOD.replace("Events are folded in timestamp order.", "word ".repeat(5100));
    assert.deepEqual(codes(text), ["warning length"]);
  });

  it("with refs, refuses a MUST that no file names", () => {
    assert.deepEqual(codes(GOOD, { refs: new Map([["IT-1", []]]) }), ["error refs"]);
    assert.deepEqual(codes(GOOD, { refs: new Map([["IT-1", ["test/fold.test.ts"]]]) }), []);
  });
});

describe("findRefs", () => {
  it("finds the files that name each id as a whole token", () => {
    const dir = mkdtempSync(join(tmpdir(), "check-design-"));
    mkdirSync(join(dir, "test"));
    mkdirSync(join(dir, "node_modules"));
    writeFileSync(join(dir, "test", "fold.test.ts"), 'it("IT-1: same state on every clone", () => {});\n');
    writeFileSync(join(dir, "test", "other.test.ts"), "// IT-10 and XIT-1 and IT-1.2 are other ids\n");
    writeFileSync(join(dir, "node_modules", "x.js"), "IT-2\n");
    const refs = findRefs(["IT-1", "IT-2"], [join(dir, "test"), join(dir, "node_modules"), join(dir, "missing")], dir);
    assert.deepEqual(refs.get("IT-1"), [join("test", "fold.test.ts")]);
    assert.deepEqual(refs.get("IT-2"), [join("node_modules", "x.js")]);
  });
});
