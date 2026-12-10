#!/usr/bin/env node
// Checks a skill folder against the Agent Skills specification and
// writing-skills' rules, so a review starts from findings rather than from an
// agent reading its own draft. Replaces skill-creator's quick_validate.py
// (Apache 2.0, changed: rewritten in Node with the checks below).
//
//   node check-skill.mjs <skill-dir> [--json]
//
// Errors (design requirement SC-5): frontmatter that can't be read; a name
// that breaks the specification or differs from its folder; a missing
// description or one over 1,024 characters; compatibility over 500
// characters; a reference over one level deep (a .md file only another
// reference names); a ledger line that is not JSON.
//
// Warnings (SC-6, SC-8, SC-60): a body over 500 lines or 5,000 tokens
// (characters / 4); no gotchas in a body over 100 lines; a description that
// doesn't open with when to use the skill; time-sensitive wording; a
// reference over 100 lines without contents; a script without --help; a
// script that runs remote code or reads credentials; a client-specific
// frontmatter field; no verdict on the current content and cases for a
// target model (or any model, without targets); neighbouring skills changed
// since the latest trigger eval; a target client no run measured.
//
// The body is everything after the frontmatter; a reference is any other .md
// file in the skill that SKILL.md names by its path; a script is a file under
// scripts/ that runs as a command (a Python __main__ entry, or a Node file
// that checks import.meta.url or has a node shebang), not a test.
//
// Prints one line per finding, or with --json one skill-check/v1 document.
// Exits 1 when there is an error, 2 on a usage error, 0 otherwise. Never
// prompts. Needs Node 22 or newer and nothing else. The functions are exported
// for check-skill.test.mjs (node --test).

import { existsSync, readFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { casesHash, contentFiles, contentHash, isDir, neighbourHash, neighboursOf, readLedger, readScope, readSkill } from "./skill.mjs";

export const USAGE = `usage: check-skill.mjs <skill-dir> [--json]

Checks a skill folder: errors where it breaks the Agent Skills specification,
warnings where it breaks writing-skills' rules or has no verdict on its
current content. Exits 1 on an error.

  --json   print one skill-check/v1 document
  --help   show this help`;

export const FORMAT = "skill-check/v1";
export const SPEC_FIELDS = new Set(["name", "description", "license", "compatibility", "metadata", "allowed-tools"]);
export const MAX_BODY_LINES = 500;
export const MAX_BODY_TOKENS = 5000;
export const GOTCHAS_FROM = 100;
export const CONTENTS_FROM = 100;
export const WIDTH = 100;

/** Tokens as the design counts them: characters / 4, rounded up. */
export const tokensOf = (text) => Math.ceil(text.length / 4);

const lineCount = (text) => (text === "" ? 0 : text.split("\n").length - (text.endsWith("\n") ? 1 : 0));
const thousands = (n) => n.toLocaleString("en-US");
const roundTo100 = (n) => Math.round(n / 100) * 100;

/** Why a name breaks the specification, or null. */
export function nameProblem(name) {
  if (!name) return "no name";
  if (name.length > 64) return `"${name}" is over 64 characters`;
  if (!/^[a-z0-9-]+$/.test(name)) return `"${name}" has characters other than lower-case letters, digits and hyphens`;
  if (name.startsWith("-") || name.endsWith("-")) return `"${name}" starts or ends with a hyphen`;
  if (name.includes("--")) return `"${name}" has two hyphens in a row`;
  return null;
}

/** True when a description opens with the condition for using the skill. */
export const opensWithTrigger = (d) => /^\s*(use (this skill )?(when|whenever|if|for)\b|when(ever)?\b)/i.test(d);

/** The first three words of a description, for quoting. */
const firstWords = (d) => `${d.trim().split(/\s+/).slice(0, 3).join(" ").replace(/[,.;:]+$/, "")}…`;

const TIME = /\b(currently|recently|nowadays|today['’]s|these days|as of (?:19|20)\d\d)\b/gi;

/** Time-sensitive wording in the body, outside code: [{ text, line }], lines counted in the file. */
export function timeWords(body, bodyLine) {
  const out = [];
  let fence = null;
  body.split("\n").forEach((text, i) => {
    const f = text.match(/^\s*(```|~~~)/);
    if (f) {
      fence = fence === null ? f[1] : f[1] === fence ? null : fence;
      return;
    }
    if (fence !== null) return;
    for (const m of text.matchAll(TIME)) out.push({ text: m[0], line: bodyLine + i });
  });
  return out;
}

/** True when the body has a gotchas section or a heading naming gotchas. */
export const hasGotchas = (body) => /^#{1,6}\s+.*\bgotchas?\b/im.test(body);

/** The .md files of the skill a text names by their path, relative to the skill. */
export function namedMarkdown(text, files) {
  const md = new Set(files.filter((f) => f.endsWith(".md") && f !== "SKILL.md"));
  const out = new Set();
  for (const m of text.matchAll(/(?:\.\/)?([A-Za-z0-9_][A-Za-z0-9_./-]*\.md)\b/g)) if (md.has(m[1])) out.add(m[1]);
  return [...out].sort();
}

/** True when a long file opens with a table of contents in its first 20 lines. */
export const hasContents = (text) => text.split("\n").slice(0, 20).some((l) => /\bcontents\b/i.test(l));

/** True when a file under scripts/ runs as a command. */
export function isScript(rel, text) {
  if (/\.test\.(mjs|js|cjs|ts)$|(^|\/)test_[^/]*\.py$|_test\.py$/.test(rel)) return false;
  if (rel.endsWith(".py")) return /if\s+__name__\s*==\s*["']__main__["']/.test(text);
  if (/\.(mjs|js|cjs)$/.test(rel)) return /^#!.*\bnode\b/.test(text) || /import\.meta\.url/.test(text) && /process\.argv/.test(text);
  return /^#!/.test(text);
}

/** True when a script answers --help (argparse gives it to Python). */
export const hasHelp = (rel, text) => /--help\b/.test(text) || (rel.endsWith(".py") && /\bargparse\b/.test(text));

const RISKY = [
  [/\b(curl|wget)\b[^\n|]*\|\s*(ba|z)?sh\b/, "pipes a download into a shell"],
  [/\beval\s*\(\s*(await\s+)?(fetch|require\(["']https?)/, "evaluates fetched code"],
  [/\bexec\s*\(\s*(urlopen|requests\.get)/, "executes fetched code"],
  // Each path has one letter in a class, so this file doesn't match its own pattern.
  [/\.aw[s]\/credentials|\.ss[h]\/id_|\.netr[c]\b|\.git-credential[s]|\.docke[r]\/config\.json/, "reads a credential path"],
];

/** The skill's own facts the findings come from. */
export function inspect(dir) {
  const skill = readSkill(dir);
  const files = contentFiles(dir);
  const read = (f) => readFileSync(join(dir, f), "utf8");
  const references = skill ? namedMarkdown(skill.text, files) : [];
  const nested = [];
  for (const ref of references) {
    for (const deeper of namedMarkdown(read(ref), files)) if (!references.includes(deeper) && !nested.includes(deeper)) nested.push(deeper);
  }
  const scripts = files
    .filter((f) => f.startsWith("scripts/"))
    .map((f) => ({ path: f, text: read(f) }))
    .filter(({ path, text }) => isScript(path, text))
    .map(({ path, text }) => ({ path, help: hasHelp(path, text), risks: RISKY.filter(([re]) => re.test(text)).map(([, why]) => why) }));
  return {
    skill,
    files,
    references: references.map((path) => {
      const text = read(path);
      return { path, lines: lineCount(text), contents: hasContents(text) };
    }),
    nested,
    scripts,
  };
}

/**
 * The ledger findings for SC-8 and SC-60: no verdict on the current content
 * and cases (per target model, or on any model), changed neighbours since the
 * latest trigger eval, and target clients nothing measured.
 */
export function ledgerFindings(dir, { scope = readScope(dir), ledger = readLedger(dir), hashes = null } = {}) {
  const out = [];
  const add = (level, check, message, extra = {}) => out.push({ level, check, message, ...extra });
  if (scope.error) add("error", "scope", scope.error);
  for (const e of ledger.errors) add("error", "ledger", e.message, { line: e.line });
  if (!ledger.exists) {
    add("warning", "ledger", "no evals/ledger.jsonl: the current content has no verdict");
    return out;
  }
  const h = hashes ?? { content: contentHash(dir), cases: casesHash(dir), neighbours: neighbourHash(neighboursOf(dir, scope)) };
  const current = (e) => e.content_hash === h.content && e.cases_hash === h.cases;
  const proofs = ledger.entries.filter((e) => e.kind === "proof");
  const currentProofs = proofs.filter(current);
  const models = scope.targets.models;
  if (models.length) {
    const missing = models.filter((m) => !currentProofs.some((e) => e.model === m));
    if (missing.length) add("warning", "ledger", `no verdict on the current content and cases for ${missing.join(", ")}: offer a release-tier rerun`, { items: missing });
  } else if (!currentProofs.length) {
    const last = proofs.at(-1);
    add("warning", "ledger", `no verdict on the current content and cases${last ? ` (the latest, ${last.date ?? "undated"}, is on other hashes)` : ""}: offer a rerun`);
  }
  const triggers = ledger.entries.filter((e) => e.kind === "trigger");
  const lastTrigger = triggers.at(-1);
  if (lastTrigger && lastTrigger.neighbour_hash && lastTrigger.neighbour_hash !== h.neighbours) {
    add("warning", "neighbours", `the neighbouring skills changed since the latest trigger eval (${lastTrigger.date ?? "undated"}): offer a rerun`);
  }
  const unmeasured = [];
  for (const client of scope.targets.clients) {
    const c = String(client).toLowerCase();
    const gaps = [];
    if (!currentProofs.some((e) => String(e.client ?? "").toLowerCase() === c)) gaps.push("proofs");
    const triggered = triggers.some((e) => e.content_hash === h.content && e.neighbour_hash === h.neighbours && String(e.client ?? "").toLowerCase() === c);
    if (scope.invocation !== "user" && !triggered) gaps.push("triggering");
    if (gaps.length) unmeasured.push(`${client} unmeasured for ${gaps.join(" and ")}`);
  }
  if (unmeasured.length) add("warning", "clients", unmeasured.join("; "), { items: unmeasured });
  return out;
}

/** Every finding for a skill folder: [{ level, check, message, items?, line? }], errors first. */
export function checkSkill(dir, opts = {}) {
  const out = [];
  const add = (level, check, message, extra = {}) => out.push({ level, check, message, ...extra });
  const facts = inspect(dir);
  const { skill } = facts;
  if (!skill) {
    add("error", "frontmatter", `no SKILL.md in ${dir}`);
    return { findings: out, facts };
  }
  if (skill.error) add("error", "frontmatter", skill.error);
  const f = skill.fields;
  if (!skill.error) {
    const np = nameProblem(f.name);
    if (np) add("error", "name", `${np}; the specification allows 1–64 lower-case letters, digits and single hyphens`);
    else if (f.name !== basename(resolve(dir))) add("error", "name", `"${f.name}" differs from its folder, ${basename(resolve(dir))}`);
    if (!f.description?.trim()) add("error", "description", "no description");
    else if (f.description.length > 1024) add("error", "description", `${f.description.length} characters; the specification allows 1,024`);
    if (f.compatibility && f.compatibility.length > 500) add("error", "compatibility", `${f.compatibility.length} characters; the specification allows 500`);
  }
  for (const n of facts.nested) add("error", "references", `${n} is named only by another reference; keep references one level deep from SKILL.md`);

  const body = skill.body;
  const lines = lineCount(body);
  const tokens = tokensOf(body);
  if (lines > MAX_BODY_LINES || tokens > MAX_BODY_TOKENS) {
    add("warning", "body", `${lines} lines, about ${thousands(roundTo100(tokens))} tokens; keep under ${MAX_BODY_LINES} lines and ${thousands(MAX_BODY_TOKENS)} tokens`);
  }
  if (f.description?.trim() && !opensWithTrigger(f.description)) {
    add("warning", "description", `opens with what the skill does ("${firstWords(f.description)}"), not when to use it`);
  }
  const time = timeWords(body, skill.bodyLine);
  if (time.length) add("warning", "time", time.map((t) => `"${t.text}" (line ${t.line})`).join(", "), { items: time });
  if (lines > GOTCHAS_FROM && !hasGotchas(body)) add("warning", "gotchas", `no gotchas section in a ${lines}-line body`);
  const bare = facts.references.filter((r) => r.lines > CONTENTS_FROM && !r.contents).sort((a, b) => b.lines - a.lines || (a.path < b.path ? -1 : 1));
  if (bare.length) {
    add("warning", "references", `no contents in ${bare.map((r, i) => `${r.path} (${r.lines}${i ? "" : " lines"})`).join(", ")}`, { items: bare.map((r) => r.path) });
  }
  const noHelp = facts.scripts.filter((s) => !s.help).map((s) => s.path);
  if (noHelp.length) add("warning", "scripts", `no --help: ${noHelp.join(", ")}`, { items: noHelp });
  for (const s of facts.scripts) for (const why of s.risks) add("warning", "security", `${s.path} ${why}`);
  const extra = Object.keys(f).filter((k) => !SPEC_FIELDS.has(k));
  if (!skill.error && extra.length) add("warning", "frontmatter", `client-specific field${extra.length > 1 ? "s" : ""} ${extra.join(", ")}; built skills keep to the specification's fields`, { items: extra });
  out.push(...ledgerFindings(dir, opts));
  const order = { error: 0, warning: 1 };
  out.sort((a, b) => order[a.level] - order[b.level]);
  return { findings: out, facts: { ...facts, body: { lines, chars: body.length, tokens } } };
}

/** Greedy word wrap of `text` to `width`, continuation lines indented by `indent`. */
export function wrap(text, firstWidth, width, indent) {
  const words = text.split(" ");
  const lines = [];
  let line = "";
  let room = firstWidth;
  for (const w of words) {
    if (line && line.length + 1 + w.length > room) {
      lines.push(line);
      line = w;
      room = width;
    } else line = line ? `${line} ${w}` : w;
  }
  lines.push(line);
  return lines.join(`\n${" ".repeat(indent)}`);
}

/** The findings as the text the command prints. */
export function formatText(findings) {
  const lead = 22;
  const lines = findings.map((f) => `${f.level.padEnd(9)}${f.check.padEnd(13)}${wrap(f.message, WIDTH - lead, WIDTH - lead, lead)}`);
  const errors = findings.filter((f) => f.level === "error").length;
  const n = (k, word) => `${k} ${word}${k === 1 ? "" : "s"}`;
  lines.push(`${n(errors, "error")}, ${n(findings.length - errors, "warning")}`);
  return lines.join("\n");
}

/** The skill-check/v1 document. */
export function toJson(dir, { findings, facts }) {
  const errors = findings.filter((f) => f.level === "error").length;
  return {
    format: FORMAT,
    skill: dir,
    name: facts.skill?.fields?.name ?? null,
    summary: { errors, warnings: findings.length - errors },
    findings,
    body: facts.body ?? null,
    references: facts.references,
    scripts: facts.scripts.map(({ path, help }) => ({ path, help })),
  };
}

function main() {
  let opt;
  try {
    opt = parseArgs({ allowPositionals: true, options: { json: { type: "boolean" }, help: { type: "boolean", short: "h" } } });
  } catch (error) {
    console.error(`check-skill: ${error.message}\n${USAGE}`);
    process.exit(2);
  }
  if (opt.values.help) {
    console.log(USAGE);
    return;
  }
  const [dir, ...extra] = opt.positionals;
  if (!dir || extra.length) {
    console.error(USAGE);
    process.exit(2);
  }
  if (!isDir(dir) || !existsSync(dir)) {
    console.error(`check-skill: ${dir} is not a folder`);
    process.exit(2);
  }
  const result = checkSkill(dir);
  if (opt.values.json) console.log(JSON.stringify(toJson(dir, result), null, 1));
  else console.log(formatText(result.findings));
  process.exit(result.findings.some((f) => f.level === "error") ? 1 : 0);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
