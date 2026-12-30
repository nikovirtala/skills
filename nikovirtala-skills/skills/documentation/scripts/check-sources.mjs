#!/usr/bin/env node
// Checks that documentation pages still rest on live records, so a change to a
// decision finds the pages it affects instead of waiting for a reader to notice:
//
//   node check-sources.mjs <dir or page>... [--decisions <adr-list.json>]
//     [--adr-index <index.md>] [--exclude <name>]... [--json]
//
// For every Markdown page it reports:
// - a relative link to a file or directory that doesn't exist (error);
// - a citation of a decision that is no longer in force: superseded,
//   deprecated, rejected, withdrawn or obsolete (error, naming the successor
//   where there is one). A page cites a decision by linking its file, or by
//   naming its number (ADR-0008) or its id;
// - no "Sources" heading, or one that isn't the page's last heading (warning;
//   README.md and index.md, which are navigation, are skipped);
// - a heading with nothing under it (warning).
//
// A decision's status comes from, in this order: the adr-list/v1 document given
// with --decisions (`adr list --json > decisions.json`); the generated index
// given with --adr-index, or docs/adr/index.md when it exists (any Markdown table
// with a Status column and a linked title); and the decision file a page links
// to, from its front matter "status:" or a "Status:" line near the top.
//
// Directories named adr, decisions, issues, design and node_modules, and dot
// directories, are records or not pages, and are skipped; --exclude adds more.
// Exits 1 when there is an error, 2 on a usage error, 0 otherwise.
//
// Needs Node 22 or newer and nothing else. The functions are exported for
// check-sources.test.mjs (node --test).

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

export const INACTIVE = ["superseded", "deprecated", "rejected", "withdrawn", "obsolete"];
export const SKIP_DIRS = ["adr", "decisions", "issues", "design", "node_modules"];
const NAVIGATION = ["readme.md", "index.md"];

/**
 * A decision: { id, display, status, successor, path } with `path` absolute or null.
 * A Map from every way a page may cite it (absolute file path, number, id) to the decision.
 */
export class Decisions {
  constructor() {
    this.byKey = new Map();
    this.list = [];
  }

  add(d) {
    this.list.push(d);
    for (const key of [d.path, d.display, d.id]) if (key && !this.byKey.has(key)) this.byKey.set(key, d);
  }

  get(key) {
    return this.byKey.get(key) ?? null;
  }
}

/** The decisions of an adr-list/v1 document; `root` resolves its body paths. */
export function decisionsFromList(doc, root) {
  if (doc?.format !== "adr-list/v1") throw new Error(`unexpected decisions format ${doc?.format}`);
  return doc.decisions.map((v) => ({
    id: v.id,
    display: v.display,
    status: v.status,
    successor: v.superseded_by ? (doc.decisions.find((x) => x.id === v.superseded_by)?.display ?? v.superseded_by) : null,
    path: v.body_path ? resolve(root, v.body_path) : null,
  }));
}

/**
 * The decisions of a generated index: every row of a Markdown table that has a Status column
 * and a link in some cell. The id is the linked file's name up to its first hyphen; the
 * number is a cell like ADR-0008; the successor is what follows "superseded by".
 */
export function decisionsFromIndex(markdown, dir) {
  const out = [];
  let statusCol = null;
  for (const line of markdown.split("\n")) {
    const row = line.match(/^\|(.*)\|\s*$/);
    if (!row) {
      statusCol = null;
      continue;
    }
    const cells = row[1].split("|").map((c) => c.trim());
    if (statusCol === null) {
      const i = cells.findIndex((c) => /^status$/i.test(c));
      statusCol = i === -1 ? -2 : i;
      continue;
    }
    if (statusCol < 0 || /^[\s:-]+$/.test(cells.join(""))) continue;
    const link = cells.map((c) => c.match(/\]\(([^)\s]+)\)/)?.[1]).find(Boolean);
    if (!link) continue;
    const status = (cells[statusCol] ?? "").toLowerCase();
    out.push({
      id: basename(link).replace(/\.md$/, "").split("-")[0],
      display: cells.find((c) => /^[A-Z]+-\d+$/.test(c)) ?? null,
      status: status.split(/\s+/)[0] ?? "",
      successor: status.match(/superseded by\s+(\S+)/i)?.[1]?.toUpperCase() ?? null,
      path: resolve(dir, decodeURI(link)),
    });
  }
  return out;
}

/** The status a record file states itself, in front matter or a "Status:" line near the top, or null. */
export function statusInFile(text) {
  const head = text.split("\n").slice(0, 30).join("\n");
  const m = head.match(/^(?:[-*]\s*)?\**status\**\s*:\s*\**\s*([A-Za-z]+)/im);
  return m ? m[1].toLowerCase() : null;
}

const LINK = /!?\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;
/** A reference definition: `[label]: target "title"`. */
const DEFINITION = /^ {0,3}\[[^\]]+\]:\s*<?([^\s>]+)>?(?:\s+.*)?$/;

/** A link target as a file path: decoded where it can be, and as written where it can't (a stray %). */
const decode = (href) => {
  try {
    return decodeURI(href);
  } catch {
    return href;
  }
};

/** The page's lines with fenced code and inline code blanked, so neither is read as a link or a heading. */
export function proseLines(text) {
  let fence = null;
  return text.split("\n").map((line) => {
    const f = line.match(/^\s*(```|~~~)/);
    if (f && (fence === null || f[1] === fence)) {
      fence = fence === null ? f[1] : null;
      return "";
    }
    return fence === null ? line.replace(/`[^`]*`/g, "``") : "";
  });
}

/**
 * The findings for one page: { level: error|warning, check, line, message }. `file` is its
 * absolute path; `decisions` a Decisions; `readFile` reads a linked record (or returns null);
 * `root` is the repository root, where a link starting with "/" points (as on GitHub).
 */
export function checkPage(text, file, decisions, { exists = existsSync, readFile = null, root = process.cwd() } = {}) {
  const out = [];
  const add = (level, check, line, message) => out.push({ level, check, line, message });
  const lines = proseLines(text);
  const cited = new Set();
  const cite = (d, line, how) => {
    if (cited.has(`${d.id}:${line}`)) return;
    cited.add(`${d.id}:${line}`);
    if (INACTIVE.includes(d.status)) {
      const name = d.display ?? d.id;
      const next = d.successor ? `; cite ${d.successor} instead, or say why the old decision still matters` : "";
      add("error", "sources", line, `cites ${name} (${how}), which is ${d.status}${next}`);
    }
  };

  lines.forEach((line, i) => {
    const n = i + 1;
    const hrefs = [...line.matchAll(LINK)].map((m) => m[1]);
    const def = line.match(DEFINITION)?.[1];
    if (def) hrefs.push(def);
    for (const href of hrefs) {
      if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith("#") || href.startsWith("//")) continue;
      const path = decode(href.replace(/[#?].*$/, ""));
      const target = path.startsWith("/") ? resolve(root, `.${path}`) : resolve(dirname(file), path);
      if (!exists(target)) {
        add("error", "links", n, `links to ${href}, which doesn't exist`);
        continue;
      }
      let d = decisions.get(target);
      if (!d && readFile && target.endsWith(".md")) {
        const status = statusInFile(readFile(target) ?? "");
        if (status && INACTIVE.includes(status)) d = { id: relative(dirname(file), target), display: null, status, successor: null };
      }
      if (d) cite(d, n, "a link");
    }
    for (const m of line.matchAll(/(?<![\w-])([A-Z]+-\d{3,}|[0-9a-z]{8})(?![\w-])/g)) {
      const d = decisions.get(m[1]);
      if (d) cite(d, n, m[1] === d.display ? "its number" : "its id");
    }
  });

  if (!NAVIGATION.includes(basename(file).toLowerCase())) {
    const headings = lines.map((l, i) => [l.match(/^#{2,6}\s+(.+?)\s*#*\s*$/)?.[1], i + 1]).filter(([h]) => h);
    const sources = headings.findIndex(([h]) => /^(sources|references)$/i.test(h));
    if (sources === -1) add("warning", "sources", null, 'no "Sources" section listing the records and files the page rests on');
    else if (sources !== headings.length - 1) add("warning", "sources", headings[sources][1], '"Sources" is not the last section');
  }

  const raw = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const h = lines[i].match(/^(#{1,6})\s+\S/);
    if (!h) continue;
    let j = i + 1;
    while (j < lines.length && raw[j].trim() === "") j++;
    const next = lines[j]?.match(/^(#{1,6})\s+\S/);
    if (j >= lines.length || (next && next[1].length <= h[1].length)) add("warning", "empty", i + 1, "a heading with nothing under it");
  }

  out.sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
  return out;
}

/** Every Markdown page under `paths`, skipping record and dot directories and `exclude` names. */
export function pagesUnder(paths, exclude = []) {
  const skip = new Set([...SKIP_DIRS, ...exclude]);
  const out = [];
  const walk = (p, top) => {
    const st = statSync(p);
    if (st.isDirectory()) {
      if (!top && (skip.has(basename(p)) || basename(p).startsWith("."))) return;
      for (const e of readdirSync(p).sort()) walk(join(p, e), false);
    } else if (p.endsWith(".md")) out.push(resolve(p));
  };
  for (const p of paths) walk(p, true);
  return out;
}

// --- the command ----------------------------------------------------------

function main() {
  let opt;
  try {
    opt = parseArgs({
      allowPositionals: true,
      options: {
        decisions: { type: "string" },
        "adr-index": { type: "string" },
        exclude: { type: "string", multiple: true },
        json: { type: "boolean" },
      },
    });
  } catch (error) {
    console.error(`check-sources: ${error.message}`);
    process.exit(2);
  }
  const fail = (msg) => {
    console.error(`check-sources: ${msg}`);
    process.exit(2);
  };
  if (opt.positionals.length === 0) fail("usage: check-sources.mjs <dir or page>... [--decisions <adr-list.json>] [--adr-index <index.md>] [--exclude <name>]... [--json]");
  for (const p of opt.positionals) if (!existsSync(p)) fail(`${p} does not exist`);

  const decisions = new Decisions();
  if (opt.values.decisions) {
    let doc;
    try {
      doc = JSON.parse(readFileSync(opt.values.decisions, "utf8"));
    } catch (error) {
      fail(`can't read ${opt.values.decisions} as JSON: ${error.message}`);
    }
    try {
      for (const d of decisionsFromList(doc, doc.root ?? ".")) decisions.add(d);
    } catch (error) {
      fail(error.message);
    }
  }
  const index = opt.values["adr-index"] ?? (existsSync("docs/adr/index.md") ? "docs/adr/index.md" : null);
  if (index) {
    if (!existsSync(index)) fail(`${index} does not exist`);
    for (const d of decisionsFromIndex(readFileSync(index, "utf8"), dirname(resolve(index)))) decisions.add(d);
  }

  const readFile = (p) => (existsSync(p) && statSync(p).isFile() ? readFileSync(p, "utf8") : null);
  const pages = pagesUnder(opt.positionals, opt.values.exclude ?? []);
  const results = pages.map((file) => ({
    file: relative(process.cwd(), file),
    findings: checkPage(readFileSync(file, "utf8"), file, decisions, { readFile }),
  }));
  const all = results.flatMap((r) => r.findings);
  const errors = all.filter((f) => f.level === "error").length;

  if (opt.values.json) {
    console.log(JSON.stringify({ format: "docs-sources-check/v1", decisions: decisions.list.length, pages: results }, null, 1));
  } else {
    for (const r of results) for (const f of r.findings) console.log(`${r.file}:${f.line ?? 1}: ${f.level} ${f.check}: ${f.message}`);
    console.log(
      `check-sources: ${pages.length} pages, ${decisions.list.length} decisions known; ${errors} errors, ${all.length - errors} warnings`,
    );
  }
  process.exit(errors > 0 ? 1 : 0);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
