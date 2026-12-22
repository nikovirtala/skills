#!/usr/bin/env node
// Compares how often the marks of a voice appear in a draft and in the author's
// own writing, so a draft that lost them is seen before the author sees it:
//
//   node check-voice.mjs <draft.md> --author <file or dir>... [--ignore <mark>]... [--json]
//
// --author is writing that no agent drafted: published pieces, messages, notes.
// The marks are dashes, questions, exclamations, emoji, asides (parentheses) and
// softeners (perhaps, I guess, maybe, ...), counted per 1,000 words. Quotes,
// headings, code and front matter are left out, on both sides. It reports a mark
// as
// - flattened: at the author's rate the draft would have 3 or more, and it has
//   less than a third of that;
// - inflated: the draft has 5 or more, over three times the author's rate.
// --ignore leaves out a mark that the voice file has changed on purpose.
//
// A finding says where to look, not what to insert: rewrite the passage the way
// the author would have said it, and the marks come with it. Exits 0 whatever it
// finds, 2 on a usage error.
//
// Needs Node 22 or newer and nothing else. The functions are exported for
// check-voice.test.mjs (node --test).

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { proseLinesOf, readMaterial } from "./check-quotes.mjs";

export const MARKS = {
  dashes: /\s[–—]\s|—/g,
  questions: /\?+/g,
  exclamations: /!+/g,
  emoji: /\p{Extended_Pictographic}|(?<=\s|^)[:;]-?[)D(]/gu,
  asides: /\(/g,
  softeners: /\b(?:perhaps|maybe|probably|possibly|I guess|I suppose|dunno|pretty|quite|kind of|sort of|a little|a bit)\b/gi,
};

/** The prose of a text, as one string: no front matter, code, headings, quotes, tags or link targets. */
export function proseOf(text) {
  return proseLinesOf(text)
    .filter(({ text: line, block }) => !block && !/^\s*(#{1,6}\s|import\s|export\s|\|)/.test(line))
    .map(({ text: line }) =>
      line
        .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
        .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/<[^>]+>|https?:\/\/\S+/g, " ")
        .replace(/(?<!\w)"[^"]+"(?!\w)|“[^”]+”|«[^»]+»/g, " "),
    )
    .join("\n");
}

/** The words of a text and how many times each mark appears in it. */
export function countMarks(text) {
  const prose = proseOf(text);
  const counts = Object.fromEntries(Object.entries(MARKS).map(([name, re]) => [name, prose.match(re)?.length ?? 0]));
  return { words: prose.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)?.length ?? 0, counts };
}

/** The marks of a draft beside the author's: { words, authorWords, marks, findings }. */
export function checkVoice(draft, authorTexts, ignore = []) {
  const d = countMarks(draft);
  const a = { words: 0, counts: Object.fromEntries(Object.keys(MARKS).map((m) => [m, 0])) };
  for (const t of authorTexts) {
    const c = countMarks(t);
    a.words += c.words;
    for (const m of Object.keys(MARKS)) a.counts[m] += c.counts[m];
  }
  const rate = (n, words) => (words === 0 ? 0 : Math.round((10000 * n) / words) / 10);
  const marks = {};
  const findings = [];
  for (const m of Object.keys(MARKS)) {
    const count = d.counts[m];
    const expected = a.words === 0 ? 0 : (a.counts[m] * d.words) / a.words;
    marks[m] = { author: rate(a.counts[m], a.words), draft: rate(count, d.words), count, expected: Math.round(expected * 10) / 10 };
    if (ignore.includes(m)) continue;
    if (expected >= 3 && count < expected / 3) findings.push({ level: "warning", check: "flattened", mark: m });
    else if (count >= 5 && count > expected * 3) findings.push({ level: "warning", check: "inflated", mark: m });
  }
  return { words: d.words, authorWords: a.words, marks, findings };
}

// --- the command ----------------------------------------------------------

const USAGE = `usage: check-voice.mjs <draft.md> --author <file or dir>... [--ignore <${Object.keys(MARKS).join("|")}>]... [--json]`;

function main() {
  const usage = (message) => {
    console.error(message ? `check-voice: ${message}\n${USAGE}` : USAGE);
    process.exit(2);
  };
  let opt;
  try {
    opt = parseArgs({
      allowPositionals: true,
      options: {
        author: { type: "string", multiple: true, default: [] },
        ignore: { type: "string", multiple: true, default: [] },
        json: { type: "boolean" },
        help: { type: "boolean" },
      },
    });
  } catch (error) {
    usage(error.message);
  }
  if (opt.values.help) {
    console.log(USAGE);
    process.exit(0);
  }
  const { author, ignore } = opt.values;
  const [draftPath, ...rest] = opt.positionals;
  if (!draftPath || rest.length > 0 || author.length === 0) usage();
  for (const m of ignore) if (!(m in MARKS)) usage(`no mark is called ${m}`);
  for (const p of [draftPath, ...author]) if (!existsSync(p)) usage(`${p} does not exist`);
  const texts = readMaterial(author, process.cwd(), { keepLines: true }).filter((m) => /\.(md|mdx|txt)$/.test(m.name));
  const r = checkVoice(readFileSync(draftPath, "utf8"), texts.map((m) => m.text), ignore);
  if (r.authorWords === 0) usage("the author's material has no .md, .mdx or .txt prose");
  if (opt.values.json) {
    console.log(JSON.stringify({ format: "story-voice-check/v1", draft: draftPath, ...r }, null, 1));
    return;
  }
  console.log("  per 1,000 words  author   draft");
  for (const [m, v] of Object.entries(r.marks)) {
    const f = r.findings.find((x) => x.mark === m);
    console.log(`  ${m.padEnd(15)} ${v.author.toFixed(1).padStart(7)} ${v.draft.toFixed(1).padStart(7)}${f ? `  ${f.check}` : ""}${ignore.includes(m) ? "  ignored" : ""}`);
  }
  console.log(`check-voice: ${r.words} words against ${r.authorWords} of the author's; ${r.findings.length} marks to look at`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
