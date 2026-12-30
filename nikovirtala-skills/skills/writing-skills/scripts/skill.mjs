// What every writing-skills script reads from a skill folder: its SKILL.md
// frontmatter and body, its files, and the hashes the ledger keys on. Ported
// from skill-creator's scripts/utils.py (Apache 2.0, changed: rewritten in
// Node, with the file walk and the hashes added).
//
// Not a command: the scripts import it. Needs Node 22 or newer and nothing
// else. The functions are exported for skill.test.mjs (node --test).

import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, relative, sep } from "node:path";

/** Folders and files no script reads, packages or hashes. */
export const SKIP_DIRS = new Set([".git", "node_modules", "__pycache__"]);
export const SKIP_FILES = new Set([".DS_Store"]);
export const SKIP_GLOBS = [/\.pyc$/];

const unquote = (v) => {
  const s = v.trim();
  if (s.length >= 2 && s[0] === '"' && s.at(-1) === '"') {
    return s.slice(1, -1).replace(/\\(["\\/bfnrt])/g, (_, c) => ({ b: "\b", f: "\f", n: "\n", r: "\r", t: "\t" })[c] ?? c);
  }
  if (s.length >= 2 && s[0] === "'" && s.at(-1) === "'") return s.slice(1, -1).replace(/''/g, "'");
  return s;
};

/**
 * The frontmatter of a SKILL.md, read as the YAML subset skills use: top-level
 * `key: value` pairs, quoted or plain, block scalars (`>`, `|`, with `-` or `+`)
 * and indented maps or lists kept as raw text. Returns { fields, body, bodyLine,
 * error }: `bodyLine` is the 1-based line the body starts on, and `error` says
 * why the frontmatter can't be read (then `fields` is {}).
 */
export function parseSkillMd(text) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  if (lines[0]?.trim() !== "---") return { fields: {}, body: text, bodyLine: 1, error: "no frontmatter: SKILL.md must start with ---" };
  const end = lines.findIndex((l, i) => i > 0 && l.trim() === "---");
  if (end < 0) return { fields: {}, body: text, bodyLine: 1, error: "the frontmatter has no closing ---" };
  const fields = {};
  const fm = lines.slice(1, end);
  for (let i = 0; i < fm.length; i++) {
    const line = fm[i];
    if (line.trim() === "" || line.trimStart().startsWith("#")) continue;
    const kv = line.match(/^([A-Za-z0-9_-]+):(?:\s+(.*)|\s*)$/);
    if (!kv) return { fields: {}, body: text, bodyLine: 1, error: `frontmatter line ${i + 2} is not "key: value": ${line.trim()}` };
    const key = kv[1];
    const value = (kv[2] ?? "").trim();
    if (key in fields) return { fields: {}, body: text, bodyLine: 1, error: `frontmatter key "${key}" appears twice` };
    const more = [];
    while (i + 1 < fm.length && (/^\s/.test(fm[i + 1]) || fm[i + 1].trim() === "")) more.push(fm[++i]);
    while (more.length && more.at(-1).trim() === "") more.pop();
    if (/^[>|][-+]?$/.test(value)) {
      const parts = more.map((l) => l.trim());
      fields[key] = value[0] === ">" ? parts.filter(Boolean).join(" ") : parts.join("\n");
    } else if (value === "" && more.length) {
      fields[key] = more.join("\n"); // a nested map or list, kept as text
    } else {
      if (/^["']/.test(value) && value.at(-1) !== value[0]) {
        return { fields: {}, body: text, bodyLine: 1, error: `the value of "${key}" opens a quote it doesn't close` };
      }
      fields[key] = unquote([value, ...more.map((l) => l.trim())].join(" "));
    }
  }
  const body = lines.slice(end + 1).join("\n");
  return { fields, body, bodyLine: end + 2, error: null };
}

/** Reads <dir>/SKILL.md; returns parseSkillMd's result with the text, or null when there is none. */
export function readSkill(dir) {
  const path = join(dir, "SKILL.md");
  if (!existsSync(path)) return null;
  const text = readFileSync(path, "utf8");
  return { ...parseSkillMd(text), text, path };
}

const skipped = (name) => SKIP_FILES.has(name) || SKIP_GLOBS.some((g) => g.test(name));

/**
 * Every file under `root`, as sorted relative paths with forward slashes.
 * `exclude(rel, isDir)` drops a path (and, for a folder, everything in it).
 * Symbolic links are not followed.
 */
export function listFiles(root, exclude = () => false) {
  const out = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const abs = join(dir, e.name);
      const rel = relative(root, abs).split(sep).join("/");
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name) && !exclude(rel, true)) walk(abs);
      } else if (e.isFile() && !skipped(e.name) && !exclude(rel, false)) {
        out.push(rel);
      }
    }
  };
  walk(root);
  return out.sort();
}

/** A skill's workspace folder name, where outputs and transcripts live and nothing is packaged. */
export const isWorkspace = (name) => /-workspace$/.test(name);

/** The files of the skill itself: everything outside evals/ and any *-workspace folder. */
export function contentFiles(dir) {
  return listFiles(dir, (rel, isDir) => isDir && (rel === "evals" || isWorkspace(basename(rel))));
}

/**
 * The development cases: everything under evals/ but scope.json, the ledger,
 * the trigger queries (triggers.json), results/ and held-out/.
 */
export function caseFiles(dir) {
  const evals = join(dir, "evals");
  if (!existsSync(evals)) return [];
  const own = new Set(["scope.json", "ledger.jsonl", "triggers.json"]);
  return listFiles(evals, (rel, isDir) => (isDir ? rel === "results" || rel === "held-out" || rel.endsWith("/results") : own.has(rel)));
}

/** The held-out cases, under evals/held-out/. */
export function heldOutFiles(dir) {
  const held = join(dir, "evals", "held-out");
  return existsSync(held) ? listFiles(held, (rel, isDir) => isDir && rel.endsWith("results")) : [];
}

const sha256 = (data) => createHash("sha256").update(data).digest("hex");

/**
 * "sha256:<hex>" over the files' relative paths and contents, so a rename and
 * an edit both change it. An empty list has a hash too. `overrides` maps a
 * path to the contents to hash in its place, such as an edit not yet applied.
 */
export function hashFiles(root, files, overrides = {}) {
  const lines = files.map((f) => `${f}\0${sha256(f in overrides ? overrides[f] : readFileSync(join(root, f)))}\n`);
  return `sha256:${sha256(lines.join(""))}`;
}

export const contentHash = (dir) => hashFiles(dir, contentFiles(dir));
export const casesHash = (dir) => hashFiles(join(dir, "evals"), caseFiles(dir));
export const heldOutHash = (dir) => hashFiles(join(dir, "evals", "held-out"), heldOutFiles(dir));

/**
 * "sha256:<hex>" over the neighbouring skills' names and descriptions, in name
 * order: what the model sees in its listing when it routes. A neighbour's body
 * or references can change without moving another skill's triggering.
 */
export function neighbourHash(dirs) {
  const lines = dirs
    .map((d) => {
      const skill = readSkill(d);
      return `${skill?.fields.name ?? basename(d)}\0${skill?.fields.description ?? ""}\n`;
    })
    .sort()
    .join("");
  return `sha256:${sha256(lines)}`;
}

/** "sha256:<hex>" of one file's bytes, or of a string. */
export const hashOf = (data) => `sha256:${sha256(data)}`;

/** The folders beside `dir` that hold a SKILL.md: a skill's default neighbours. */
export function siblingSkills(dir) {
  const parent = join(dir, "..");
  return readdirSync(parent, { withFileTypes: true })
    .filter((e) => e.isDirectory() && e.name !== basename(dir) && existsSync(join(parent, e.name, "SKILL.md")))
    .map((e) => join(parent, e.name))
    .sort();
}

/** True when `path` is a folder. */
export const isDir = (path) => {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false; // expected: the path does not exist
  }
};

/**
 * The entries of evals/ledger.jsonl: { entries, errors }, each error
 * { line, message } for a line that is not a JSON object. No file, no entries.
 */
export function readLedger(dir) {
  const path = join(dir, "evals", "ledger.jsonl");
  if (!existsSync(path)) return { exists: false, entries: [], errors: [] };
  const entries = [];
  const errors = [];
  readFileSync(path, "utf8")
    .split("\n")
    .forEach((text, i) => {
      if (!text.trim()) return;
      try {
        const e = JSON.parse(text);
        if (!e || typeof e !== "object" || Array.isArray(e)) throw new Error("not a JSON object");
        entries.push({ ...e, line: i + 1 });
      } catch (error) {
        errors.push({ line: i + 1, message: `ledger line ${i + 1} is not a JSON object: ${error.message}` });
      }
    });
  return { exists: true, entries, errors };
}

/**
 * evals/scope.json, with defaults: { type, invocation, targets: { models,
 * clients }, tools, neighbours }, or { error } when it can't be read. `tools`
 * are the tools its cases need beyond the read-only set, granted on every proof. No file is a
 * general-purpose skill with no targets.
 */
export function readScope(dir) {
  const path = join(dir, "evals", "scope.json");
  const defaults = { schema: "skill-scope/v1", type: null, invocation: null, targets: { models: [], clients: [] }, tools: [], neighbours: null };
  if (!existsSync(path)) return { ...defaults, exists: false };
  try {
    const s = JSON.parse(readFileSync(path, "utf8"));
    return {
      ...defaults,
      ...s,
      targets: { models: s.targets?.models ?? [], clients: s.targets?.clients ?? [] },
      exists: true,
    };
  } catch (error) {
    return { ...defaults, exists: true, error: `evals/scope.json is not JSON: ${error.message}` };
  }
}

/** The neighbouring skill folders: those scope.json lists (relative to the skill), else the siblings. */
export function neighboursOf(dir, scope = readScope(dir)) {
  return Array.isArray(scope.neighbours) ? scope.neighbours.map((p) => join(dir, p)).filter(isDir) : siblingSkills(dir);
}
