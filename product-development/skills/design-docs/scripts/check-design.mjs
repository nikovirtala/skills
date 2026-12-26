#!/usr/bin/env node
// Checks the mechanical half of a design doc, the part a script can judge, so
// the review (section 7 of the design-docs skill) starts from findings rather
// than from an agent reading its own draft:
//
//   node check-design.mjs <design.md> [--refs <dir>]... [--json]
//
// - the title starts "Design document: ";
// - the ten sections are there, in order (or the five of a mini design, when
//   the text before the first section says "mini design");
// - every requirement has an id (PL-3), one MUST, SHOULD or MAY, or says
//   "Withdrawn", and no id is used twice;
// - every open question has an id (Q-1), and none is used twice;
// - the worked examples state an expected result, the overview names the
//   weakest part, and there are two alternatives or more, doing nothing among
//   them;
// - no dates or phases of a plan, and about ten pages at most.
//
// With --refs, every MUST that is not withdrawn has to be named in some file
// under those directories (tests, code): a MUST no file names is untested, or
// no longer true. Use it once the design is being built.
//
// Prints one line per finding, "<file>:<line>: <error|warning> <check>: <text>",
// or with --json one design-check/v1 document. Exits 1 when there is an error,
// 2 on a usage error, 0 otherwise.
//
// Needs Node 22 or newer and nothing else. The functions are exported for
// check-design.test.mjs (node --test).

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

/** The ten sections, in order; each with the other headings it may go by. */
export const SECTIONS = [
  ["Context and scope", ["Context"]],
  ["Why a design doc", []],
  ["Goals and non-goals", ["Goals"]],
  ["Overview", []],
  ["Detailed design", ["Design"]],
  ["Requirements", []],
  ["Worked examples", ["Examples"]],
  ["Alternatives considered", ["Alternatives"]],
  ["Cross-cutting concerns", []],
  ["Open questions", []],
];
export const MINI = ["Context and scope", "Goals and non-goals", "Detailed design", "Requirements", "Alternatives considered"];

const ID = /^([A-Z][A-Z0-9]*-\d+)(?![\w-])/;
const QID = /^(Q-\d+)(?![\w-])/;
const LEVEL = /\b(MUST|SHOULD|MAY)\b/g;
const WORDS_PER_PAGE = 500;
const MAX_PAGES = 10;

const norm = (s) => s.toLowerCase().replace(/[^a-z ]/g, "").replace(/\s+/g, " ").trim();

/** The section a heading stands for, by its name or one of its other names, or null. */
export function sectionOf(heading) {
  const h = norm(heading);
  for (const [name, aliases] of SECTIONS) {
    if ([name, ...aliases].some((n) => h === norm(n))) return name;
  }
  return null;
}

/**
 * The design's title, its `## ` sections (with each one's lines, numbered from 1) and the
 * text before the first section. Headings inside fenced code are not headings.
 */
export function parseDesign(text) {
  const lines = text.split("\n");
  const sections = [];
  let title = null;
  let titleLine = null;
  const preamble = [];
  let fence = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const n = i + 1;
    const f = line.match(/^\s*(```|~~~)/);
    if (f && (fence === null || f[1] === fence)) fence = fence === null ? f[1] : null;
    const inCode = fence !== null || f !== null;
    if (!inCode && title === null && /^#\s+/.test(line)) {
      title = line.replace(/^#\s+/, "").trim();
      titleLine = n;
      continue;
    }
    const h = !inCode && line.match(/^##\s+(.+?)\s*#*\s*$/);
    if (h) {
      sections.push({ heading: h[1], name: sectionOf(h[1]), line: n, lines: [] });
    } else if (sections.length) {
      sections.at(-1).lines.push({ n, text: line, code: inCode });
    } else {
      preamble.push(line);
    }
  }
  return { title, titleLine, sections, preamble: preamble.join("\n") };
}

/**
 * The items of a section: top-level list items (with their indented continuation lines),
 * table rows below a table's header, and `### ` headings. Code is skipped. With
 * `{ paragraphs: true }`, a paragraph that starts with a bold lead (`**Do nothing.** ...`) is an item too.
 */
export function itemsOf(section, { paragraphs = false } = {}) {
  const items = [];
  let inTable = false;
  for (const { n, text, code } of section?.lines ?? []) {
    if (code) continue;
    const list = text.match(/^(?:[-*+]|\d+[.)])\s+(.*)$/);
    const row = text.match(/^\|(.*)\|\s*$/);
    const sub = text.match(/^###+\s+(.+)$/);
    if (row) {
      if (!inTable) {
        inTable = true; // the header row
        continue;
      }
      if (/^[\s|:-]+$/.test(row[1])) continue;
      const cells = row[1].split("|").map((c) => c.trim());
      items.push({ n, text: cells.join(" "), first: cells[0], kind: "row" });
      continue;
    }
    inTable = false;
    const para = paragraphs && text.match(/^\*\*[^*].*?\*\*(.*)$/);
    if (list) items.push({ n, text: list[1], first: list[1], kind: "list" });
    else if (para) items.push({ n, text, first: text, kind: "paragraph" });
    else if (sub) items.push({ n, text: sub[1], first: sub[1], kind: "heading" });
    else if (/^\s+\S/.test(text) && items.length && items.at(-1).kind === "list") items.at(-1).text += ` ${text.trim()}`;
  }
  return items;
}

const stripMarks = (s) => s.replace(/^[*_`\s]+/, "").replace(/[*_`]/g, "");

/** The requirements: id, level (MUST, SHOULD, MAY or null), withdrawn, line, text. */
export function requirementsOf(design) {
  const section = design.sections.find((s) => s.name === "Requirements");
  return itemsOf(section)
    .filter((i) => i.kind !== "heading")
    .map((i) => {
      const levels = [...i.text.matchAll(LEVEL)].map((m) => m[1]);
      return {
        id: stripMarks(i.first).match(ID)?.[1] ?? null,
        level: levels[0] ?? null,
        levels: levels.length,
        withdrawn: /\bwithdrawn\b/i.test(i.text),
        line: i.n,
        text: i.text,
      };
    });
}

/** The open questions: id (or null), line, text. */
export function questionsOf(design) {
  const section = design.sections.find((s) => s.name === "Open questions");
  return itemsOf(section)
    .filter((i) => i.kind !== "heading")
    .map((i) => ({ id: stripMarks(i.first).match(QID)?.[1] ?? null, line: i.n, text: i.text }));
}

const bodyText = (section) =>
  (section?.lines ?? [])
    .filter((l) => !l.code)
    .map((l) => l.text)
    .join("\n");

/** Every file under `dirs` that names each id, as paths relative to `base`. */
export function findRefs(ids, dirs, base = process.cwd()) {
  const found = new Map(ids.map((id) => [id, []]));
  const patterns = ids.map((id) => [id, new RegExp(`(?<![\\w-])${id}(?![\\w-]|\\.\\d)`)]);
  const walk = (path) => {
    let st;
    try {
      st = statSync(path);
    } catch {
      return; // expected: a directory given with --refs may not exist yet
    }
    if (st.isDirectory()) {
      for (const e of readdirSync(path)) if (e !== "node_modules" && !e.startsWith(".")) walk(join(path, e));
    } else if (st.isFile() && st.size < 1_000_000) {
      const text = readFileSync(path, "utf8");
      for (const [id, re] of patterns) if (re.test(text)) found.get(id).push(relative(base, path));
    }
  };
  for (const d of dirs) walk(d);
  return found;
}

/**
 * The findings for a design doc's text: { level: error|warning, check, line, message }.
 * `refs` is a Map of requirement id to the files that name it, when --refs was given.
 */
export function checkDesign(text, { refs = null } = {}) {
  const design = parseDesign(text);
  const out = [];
  const add = (level, check, line, message) => out.push({ level, check, line, message });

  if (design.title === null) add("error", "title", 1, 'no "# Design document: <name>" heading');
  else if (!/^Design document: \S/.test(design.title)) {
    add("error", "title", design.titleLine, `the title starts "Design document: ", then names the thing (is "${design.title}")`);
  }

  const mini = /\bmini design\b/i.test(design.preamble);
  const expected = mini ? MINI : SECTIONS.map(([name]) => name);
  const found = design.sections.filter((s) => s.name !== null);
  for (const name of expected) {
    if (!found.some((s) => s.name === name)) add("error", "sections", null, `no "${name}" section${mini ? " (mini design)" : ""}`);
  }
  const order = found.map((s) => s.name).filter((n) => expected.includes(n));
  for (let i = 1; i < order.length; i++) {
    if (expected.indexOf(order[i]) < expected.indexOf(order[i - 1])) {
      const s = found.find((x) => x.name === order[i]);
      add("error", "sections", s.line, `"${s.heading}" comes before "${order[i - 1]}" in the expected order`);
    }
  }
  const seen = new Set();
  for (const s of found) {
    if (seen.has(s.name)) add("error", "sections", s.line, `a second "${s.name}" section`);
    seen.add(s.name);
  }

  const reqs = requirementsOf(design);
  const reqSection = design.sections.find((s) => s.name === "Requirements");
  if (reqSection && reqs.length === 0) add("error", "requirements", reqSection.line, "the Requirements section lists no requirement");
  const ids = new Map();
  for (const r of reqs) {
    if (r.id === null) {
      const near = stripMarks(r.text).match(/^([A-Z][A-Z0-9]*\d+)\b/)?.[1];
      const what = near ? `"${near}" is not an id: it needs a project prefix and a hyphen, as in PL-3` : "a requirement without an id such as PL-3";
      add("error", "requirements", r.line, what);
    }
    else if (ids.has(r.id)) add("error", "requirements", r.line, `${r.id} is used twice (first on line ${ids.get(r.id)}); ids are never reused`);
    else ids.set(r.id, r.line);
    if (!r.withdrawn && r.level === null) add("error", "requirements", r.line, `${r.id ?? "a requirement"} has no MUST, SHOULD or MAY`);
    if (!r.withdrawn && r.levels > 1) {
      add("warning", "requirements", r.line, `${r.id ?? "a requirement"} has ${r.levels} MUST, SHOULD or MAY; one requirement per line`);
    }
  }

  const qs = questionsOf(design);
  const qids = new Map();
  for (const q of qs) {
    if (q.id === null) add("error", "questions", q.line, "an open question without an id such as Q-1");
    else if (qids.has(q.id)) add("error", "questions", q.line, `${q.id} is used twice (first on line ${qids.get(q.id)})`);
    else qids.set(q.id, q.line);
  }

  const examples = design.sections.find((s) => s.name === "Worked examples");
  if (examples && !/\b(expected|result)\b/i.test(bodyText(examples))) {
    add("warning", "examples", examples.line, "no worked example states an expected result");
  }

  const overview = design.sections.find((s) => s.name === "Overview");
  if (overview && !/\b(weak|weakest|risk|riskiest)\b/i.test(bodyText(overview))) {
    add("warning", "overview", overview.line, "the overview doesn't name the weakest part");
  }

  const alts = design.sections.find((s) => s.name === "Alternatives considered");
  if (alts) {
    const items = itemsOf(alts, { paragraphs: true });
    if (items.length < 2) add("error", "alternatives", alts.line, `${items.length} alternative${items.length === 1 ? "" : "s"}; describe two or more`);
    const nothing = /\b(do(ing)? nothing|status quo|no change|what exists|as it is|keep (it|things|the current))\b/i;
    if (!nothing.test(bodyText(alts))) add("error", "alternatives", alts.line, "doing nothing is not among the alternatives");
  }

  const goals = design.sections.find((s) => s.name === "Goals and non-goals");
  if (goals && !/non-?goals?/i.test(bodyText(goals))) {
    add("warning", "goals", goals.line, "no non-goals");
  }

  for (const s of design.sections) {
    if (/\b(phases?|roadmap|timeline|milestones?|schedule)\b/i.test(s.heading)) {
      add("warning", "plan", s.line, `"${s.heading}" looks like a plan; plans come from the plan-work skill`);
    }
    for (const l of s.lines) {
      if (!l.code && /\b(Q[1-4] 20\d\d|sprint \d+|by (the )?end of (Q[1-4]|20\d\d))\b/i.test(l.text)) {
        add("warning", "plan", l.n, "a date or deadline; plans and dates come from the plan-work skill");
      }
    }
  }

  const words = design.sections
    .flatMap((s) => s.lines)
    .filter((l) => !l.code)
    .reduce((sum, l) => sum + (l.text.match(/\S+/g)?.length ?? 0), 0);
  if (words > WORDS_PER_PAGE * MAX_PAGES) {
    add("warning", "length", null, `about ${Math.round(words / WORDS_PER_PAGE)} pages (${words} words); aim for ${MAX_PAGES} or fewer`);
  }

  if (refs) {
    for (const r of reqs) {
      if (r.id && r.level === "MUST" && !r.withdrawn && (refs.get(r.id) ?? []).length === 0) {
        add("error", "refs", r.line, `no test or code names ${r.id}; it is untested, or no longer true`);
      }
    }
  }

  out.sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
  return { findings: out, requirements: reqs, questions: qs };
}

// --- the command ----------------------------------------------------------

function main() {
  let opt;
  try {
    opt = parseArgs({
      allowPositionals: true,
      options: { refs: { type: "string", multiple: true }, json: { type: "boolean" } },
    });
  } catch (error) {
    console.error(`check-design: ${error.message}`);
    process.exit(2);
  }
  const [file, ...extra] = opt.positionals;
  if (!file || extra.length) {
    console.error("usage: check-design.mjs <design.md> [--refs <dir>]... [--json]");
    process.exit(2);
  }
  if (!existsSync(file)) {
    console.error(`check-design: ${file} does not exist`);
    process.exit(2);
  }
  const text = readFileSync(file, "utf8");
  const ids = requirementsOf(parseDesign(text))
    .map((r) => r.id)
    .filter(Boolean);
  const refDirs = opt.values.refs ?? [];
  const refs = refDirs.length ? findRefs(ids, refDirs) : null;
  const { findings, requirements, questions } = checkDesign(text, { refs });

  if (opt.values.json) {
    const doc = {
      format: "design-check/v1",
      file,
      findings,
      requirements: requirements.map(({ id, level, withdrawn, line }) => ({
        id,
        level,
        withdrawn,
        line,
        refs: refs ? (refs.get(id) ?? []) : null,
      })),
      questions: questions.map(({ id, line }) => ({ id, line })),
    };
    console.log(JSON.stringify(doc, null, 1));
  } else {
    for (const f of findings) console.log(`${file}:${f.line ?? 1}: ${f.level} ${f.check}: ${f.message}`);
    const errors = findings.filter((f) => f.level === "error").length;
    const musts = requirements.filter((r) => r.level === "MUST" && !r.withdrawn).length;
    console.log(
      `check-design: ${errors} errors, ${findings.length - errors} warnings; ${requirements.length} requirements (${musts} MUST), ${questions.length} open questions`,
    );
  }
  process.exit(findings.some((f) => f.level === "error") ? 1 : 0);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
