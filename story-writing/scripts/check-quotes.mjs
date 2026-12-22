#!/usr/bin/env node
// Checks that every quote in a story draft is in the material, word for word,
// so "quotes are exact" (section 6 of the story-writing skill) is checked
// rather than remembered:
//
//   node check-quotes.mjs <draft.md> <material file or dir>... [--min-words 2] [--json]
//
// A quote is text in double quotes (straight or curly, or « ») of at least
// --min-words words, a Markdown blockquote line, or a line inside an HTML
// <blockquote> (a pull quote). Front matter and code are skipped; a
// quote mark that pairs with none on its line (an inch mark, a quote wrapped over
// two lines) is a warning, because the quote it belongs to is not checked. Each quote is looked
// up in every text file of the material (transcripts, notes, messages, git log
// exports, published pieces) with quote marks, apostrophes, dashes, Markdown
// emphasis and whitespace made uniform, and an ellipsis splitting it into parts
// that must each be found. It reports:
// - a quote found exactly: nothing;
// - a quote found only when case is ignored (warning);
// - a quote not found (error), with the longest opening found and where, which
//   is usually the place the quote was polished.
//
// It also lists the draft's web links, for opening before the draft goes to the
// author. Exits 1 when a quote is not found, 2 on a usage error, 0 otherwise.
// A translated quote is never found; the draft says so beside it, and the
// reviewer answers that finding.
//
// Needs Node 22 or newer and nothing else. The functions are exported for
// check-quotes.test.mjs (node --test).

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

/** Text made comparable: one kind of quote mark, apostrophe and dash, no emphasis, single spaces. */
export function normalize(text) {
  return text
    .replace(/[‘’‛′`]/g, "'")
    .replace(/[“”„«»]/g, '"')
    .replace(/[–—−]/g, "-")
    .replace(/…/g, "...")
    .replace(/ /g, " ")
    .replace(/(\*\*|__|\*|_)(?=\S)|(?<=\S)(\*\*|__|\*|_)/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const words = (s) => s.match(/\S+/g)?.length ?? 0;

const INLINE = /(?<![\w])"([^"]+?)"(?!\w)|“([^”]+)”|«\s*([^»]+?)\s*»/g;

/**
 * The prose lines of a draft: { text, line, block }, where block is a line of a Markdown or an
 * HTML blockquote. Front matter, fenced code, inline code and the blockquote tags are left out,
 * and a line keeps its number.
 */
export function proseLinesOf(draft) {
  const out = [];
  const lines = draft.split("\n");
  let i = 0;
  if (/^---\s*$/.test(lines[0] ?? "")) {
    const end = lines.findIndex((l, n) => n > 0 && /^(---|\.\.\.)\s*$/.test(l));
    if (end > 0) i = end + 1;
  }
  let fence = null;
  let html = false;
  for (; i < lines.length; i++) {
    const raw = lines[i];
    const f = raw.match(/^\s*(```|~~~)/);
    if (f && (fence === null || f[1] === fence)) {
      fence = fence === null ? f[1] : null;
      continue;
    }
    if (fence !== null) continue;
    const line = raw.replace(/`[^`]*`/g, "");
    if (html || /<blockquote\b/i.test(line)) {
      html = !/<\/blockquote>/i.test(line);
      const text = line.replace(/<[^>]+>/g, "").trim();
      if (text) out.push({ text, line: i + 1, block: true });
      continue;
    }
    const block = line.match(/^\s*>\s?(.*)$/);
    out.push({ text: block ? block[1] : line, line: i + 1, block: Boolean(block) });
  }
  return out;
}

/** The quotes of a draft: { text, line, kind: inline|block }, outside front matter and code. */
export function quotesOf(draft, minWords = 2) {
  const out = [];
  for (const { text: line, line: n, block } of proseLinesOf(draft)) {
    if (block) {
      const text = line.replace(/^["“«]|["”»]$/g, "").trim();
      if (words(text) >= minWords) out.push({ text, line: n, kind: "block" });
      continue;
    }
    for (const m of line.matchAll(INLINE)) {
      const text = (m[1] ?? m[2] ?? m[3]).trim();
      if (words(text) >= minWords && !/^https?:/.test(text)) out.push({ text, line: n, kind: "inline" });
    }
  }
  return out;
}

/**
 * The lines with a double quote mark that opens or closes no quote (an inch mark, or a quote
 * wrapped over two lines), which are therefore not checked.
 */
export function unpairedOf(draft) {
  return proseLinesOf(draft)
    .filter(({ text, block }) => !block && /["“”«»]/.test(text.replace(INLINE, "")))
    .map(({ line }) => line);
}

/** The draft's web links, in order, each once. */
export function linksOf(draft) {
  return [...new Set([...draft.matchAll(/https?:\/\/[^\s)>\]"']+/g)].map((m) => m[0].replace(/[.,;:]$/, "")))];
}

/**
 * Where a quote is in the material: { found: exact|case|no, source, opening, openingSource }.
 * `material` is [{ name, text }] with text already normalized. An ellipsis splits the quote
 * into parts; each must be found in the same source.
 */
export function findQuote(quote, material) {
  const parts = normalize(quote)
    .split(/\s*(?:\.\.\.|\[\.\.\.\])\s*/)
    .map((p) => p.replace(/^[,;:.\s]+|[,;:\s]+$/g, ""))
    .filter(Boolean);
  if (parts.length === 0) return { found: "exact", source: null };
  for (const m of material) if (parts.every((p) => m.text.includes(p))) return { found: "exact", source: m.name };
  for (const m of material) {
    const lower = m.text.toLowerCase();
    if (parts.every((p) => lower.includes(p.toLowerCase()))) return { found: "case", source: m.name };
  }
  // The longest opening of the first part that is found, at least three words.
  const w = parts[0].split(" ");
  for (let n = w.length - 1; n >= 3; n--) {
    const opening = w.slice(0, n).join(" ");
    const m = material.find((x) => x.text.includes(opening));
    if (m) return { found: "no", source: null, opening, openingSource: m.name };
  }
  return { found: "no", source: null, opening: null, openingSource: null };
}

/**
 * Every text file under `paths` as { name, text }; binaries and large files are skipped. The text
 * is normalized, which joins its lines, unless `keepLines` asks for it as it is.
 */
export function readMaterial(paths, base = process.cwd(), { keepLines = false } = {}) {
  const out = [];
  const walk = (p) => {
    const st = statSync(p);
    if (st.isDirectory()) {
      for (const e of readdirSync(p).sort()) if (e !== "node_modules" && !e.startsWith(".")) walk(join(p, e));
    } else if (st.isFile() && st.size < 5_000_000) {
      const buf = readFileSync(p);
      if (buf.includes(0)) return;
      const text = buf.toString("utf8");
      out.push({ name: relative(base, p) || p, text: keepLines ? text : normalize(text) });
    }
  };
  for (const p of paths) walk(p);
  return out;
}

/** The findings for a draft: { level, check, line, message }, and its links. */
export function checkQuotes(draft, material, { minWords = 2 } = {}) {
  const findings = [];
  for (const q of quotesOf(draft, minWords)) {
    const r = findQuote(q.text, material);
    const short = q.text.length > 60 ? `${q.text.slice(0, 57)}...` : q.text;
    if (r.found === "case") {
      findings.push({ level: "warning", check: "quotes", line: q.line, message: `"${short}" is in ${r.source} only with different capitals` });
    } else if (r.found === "no") {
      const hint = r.opening ? `; its opening "${r.opening}" is in ${r.openingSource}, so the rest was changed` : "";
      findings.push({ level: "error", check: "quotes", line: q.line, message: `"${short}" is not in the material${hint}` });
    }
  }
  for (const line of unpairedOf(draft)) {
    findings.push({ level: "warning", check: "quotes", line, message: "a quote mark that opens or closes no quote on this line; a quote wrapped over lines is not checked" });
  }
  findings.sort((a, b) => a.line - b.line);
  return { findings, links: linksOf(draft) };
}

// --- the command ----------------------------------------------------------

function main() {
  let opt;
  try {
    opt = parseArgs({
      allowPositionals: true,
      options: { "min-words": { type: "string", default: "2" }, json: { type: "boolean" } },
    });
  } catch (error) {
    console.error(`check-quotes: ${error.message}`);
    process.exit(2);
  }
  const [draftPath, ...materialPaths] = opt.positionals;
  const minWords = Number(opt.values["min-words"]);
  if (!draftPath || materialPaths.length === 0 || !Number.isInteger(minWords) || minWords < 1) {
    console.error("usage: check-quotes.mjs <draft.md> <material file or dir>... [--min-words 2] [--json]");
    process.exit(2);
  }
  for (const p of [draftPath, ...materialPaths]) {
    if (!existsSync(p)) {
      console.error(`check-quotes: ${p} does not exist`);
      process.exit(2);
    }
  }
  const draft = readFileSync(draftPath, "utf8");
  const draftAbs = resolve(draftPath);
  const material = readMaterial(materialPaths).filter((m) => resolve(m.name) !== draftAbs);
  const quotes = quotesOf(draft, minWords).length;
  const { findings, links } = checkQuotes(draft, material, { minWords });
  const errors = findings.filter((f) => f.level === "error").length;
  if (opt.values.json) {
    console.log(JSON.stringify({ format: "story-quotes-check/v1", draft: draftPath, quotes, findings, links }, null, 1));
  } else {
    for (const f of findings) console.log(`${draftPath}:${f.line}: ${f.level} ${f.check}: ${f.message}`);
    if (links.length) console.log(`links to open:\n${links.map((l) => `  ${l}`).join("\n")}`);
    console.log(`check-quotes: ${quotes} quotes in ${material.length} material files; ${errors} not found, ${findings.length - errors} warnings`);
  }
  process.exit(errors > 0 ? 1 : 0);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
