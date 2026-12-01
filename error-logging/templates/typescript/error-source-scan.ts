/**
 * Template from the error-logging skill (https://github.com/nikovirtala/skills/tree/main/error-logging): the guard scan, for what
 * oxlint has no rule for. Which catches and promise catches drop the source of an error, or turn it into text and keep nothing else.
 * It reads the source with a small lexer (strings, templates, comments and regular expressions are blanked out, brace and parenthesis
 * matching does the rest), so it needs no compiler API and works with any TypeScript version.
 *
 * It covers every TypeScript and JavaScript file under the repository, except the paths of `.lintignore` (tests, declarations,
 * installed and recorded code): a new package or script is covered because it exists, not because it was added to a list.
 *
 * Use it from a test (see the skill's error-source-guard.test.ts) and, for the inventory of an existing project, from the command line:
 *
 *   node error-source-scan.ts [repository root]    # prints every finding, exits 1 if there is one
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

/** The repository root: where `.lintignore` is. Defaults to the working directory; tests and the CLI pass it. */
export const REPO = path.resolve(process.env["ERROR_SOURCE_ROOT"] ?? process.cwd());

export interface Finding {
  readonly rule: "unused-catch" | "swallowing-promise-catch" | "error-without-cause" | "error-text-in-message";
  readonly line: number;
  readonly text: string;
}

const EXPECTED = /\bexpected:\s*\S+/;
const CODE = /\.(?:ts|tsx|mts|cts|js|mjs|cjs|jsx)$/;

/** The patterns of `.lintignore` (the one list of excluded paths), as matchers over a path relative to the repository. */
export function lintIgnore(repo: string = REPO): (relative: string) => boolean {
  const lines = fs
    .readFileSync(path.join(repo, ".lintignore"), "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l !== "" && !l.startsWith("#"));
  const glob = (pattern: string): RegExp => new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*")}$`);
  const rules = lines.map((l) => ({ directory: l.endsWith("/"), match: glob(l.replace(/\/$/, "")) }));
  return (relative) => {
    const parts = relative.split("/");
    return rules.some((r) => (r.directory ? parts.slice(0, -1).some((part) => r.match.test(part)) : r.match.test(parts[parts.length - 1] as string)));
  };
}

/** Every directory that is a Node package (has a package.json), relative to the repository, outside the ignored paths. */
export function packageDirs(repo: string = REPO): string[] {
  return walk(repo, repo, lintIgnore(repo), "package.json").map((f) => path.relative(repo, path.dirname(f)) || ".");
}

function walk(repo: string, dir: string, ignored: (relative: string) => boolean, only?: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    const relative = path.relative(repo, full).split(path.sep).join("/");
    if (e.isDirectory()) return e.name.startsWith(".") || ignored(`${relative}/x`) ? [] : walk(repo, full, ignored, only);
    if (ignored(relative)) return [];
    return (only === undefined ? CODE.test(e.name) : e.name === only) ? [full] : [];
  });
}

/** The files this guard covers: all the code of the repository outside `.lintignore`. */
export function scannedFiles(repo: string = REPO): string[] {
  return walk(repo, repo, lintIgnore(repo));
}

/**
 * The code with comments, strings, template text and regular expressions blanked to spaces (same length, same lines), so that a
 * brace or a word inside them does not count. `${...}` inside a template stays: it is code.
 */
export function mask(src: string): string {
  const out = src.split("");
  const blank = (from: number, to: number): void => {
    for (let k = from; k < to; k++) if (out[k] !== "\n") out[k] = " ";
  };
  const templates: number[] = []; // brace depth at which each open template's `${` started
  let depth = 0;
  let lastSignificant = "";
  let n = 0;
  const regexAllowed = (): boolean => lastSignificant === "" || "(,=:[!&|?{};+-*%<>~^".includes(lastSignificant);
  const skipTemplate = (from: number): number => {
    // from: just after the opening backtick or just after the `}` that closes a `${`; returns the index after the closing backtick, or after a `${`
    let p = from;
    while (p < src.length) {
      const c = src[p];
      if (c === "\\") p += 2;
      else if (c === "`") {
        blank(from, p);
        return p + 1;
      } else if (c === "$" && src[p + 1] === "{") {
        blank(from, p);
        templates.push(depth);
        depth++;
        return p + 2;
      } else p++;
    }
    blank(from, src.length);
    return src.length;
  };
  while (n < src.length) {
    const c = src[n] as string;
    const next = src[n + 1];
    if (c === "/" && next === "/") {
      const end = src.indexOf("\n", n);
      const stop = end < 0 ? src.length : end;
      blank(n, stop);
      n = stop;
    } else if (c === "/" && next === "*") {
      const end = src.indexOf("*/", n + 2);
      const stop = end < 0 ? src.length : end + 2;
      blank(n, stop);
      n = stop;
    } else if (c === '"' || c === "'") {
      let p = n + 1;
      while (p < src.length && src[p] !== c && src[p] !== "\n") p += src[p] === "\\" ? 2 : 1;
      blank(n + 1, p);
      n = p + 1;
      lastSignificant = c;
    } else if (c === "`") {
      n = skipTemplate(n + 1);
      lastSignificant = "`";
    } else if (c === "/" && regexAllowed()) {
      let p = n + 1;
      let inClass = false;
      while (p < src.length && src[p] !== "\n" && (inClass || src[p] !== "/")) {
        if (src[p] === "\\") p++;
        else if (src[p] === "[") inClass = true;
        else if (src[p] === "]") inClass = false;
        p++;
      }
      blank(n + 1, p);
      n = p + 1;
      lastSignificant = "/";
    } else {
      if (c === "{") depth++;
      if (c === "}") {
        depth--;
        if (templates.length > 0 && templates[templates.length - 1] === depth) {
          templates.pop();
          n = skipTemplate(n + 1);
          lastSignificant = "`";
          continue;
        }
      }
      if (!/\s/.test(c)) lastSignificant = c;
      n++;
    }
  }
  return out.join("");
}

/** The index of the bracket that closes the one at `open` (in masked text), or -1. */
function closing(masked: string, open: number): number {
  const pairs: Record<string, string> = { "{": "}", "(": ")", "[": "]" };
  const want = pairs[masked[open] as string] as string;
  const opener = masked[open] as string;
  let depth = 0;
  for (let k = open; k < masked.length; k++) {
    if (masked[k] === opener) depth++;
    else if (masked[k] === want && --depth === 0) return k;
  }
  return -1;
}

/** The arguments of a call, split at its own commas (`args` starts at the opening parenthesis), each trimmed. */
function topLevelArguments(args: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let current = "";
  for (const c of args.slice(1)) {
    if ("([{".includes(c)) depth++;
    if (")]}".includes(c)) depth--;
    if (c === "," && depth === 0) {
      out.push(current.trim());
      current = "";
    } else current += c;
  }
  out.push(current.trim());
  return out;
}


/** What a caught error's text is read with: `err.message`, `(err as Error).message`, `String(err)`, `${err}`, `err.toString()`, `errorMessage(err)`. */
function textReads(name: string): RegExp[] {
  const n = name.replace(/\$/g, "\\$");
  return [
    new RegExp(`\\(\\s*${n}\\s+as\\s+[^)]*\\)\\s*\\??\\.\\s*(?:message|toString\\s*\\()`, "g"),
    new RegExp(`(?<![\\w$.])${n}\\s*\\??\\.\\s*(?:message\\b|toString\\s*\\()`, "g"),
    new RegExp(`\\bString\\(\\s*${n}\\s*\\)`, "g"),
    new RegExp(`\\$\\{\\s*${n}\\s*\\}`, "g"),
    new RegExp(`\\b\\w*[Mm]essage\\w*\\(\\s*${n}\\s*\\)`, "g"),
  ];
}

/**
 * The index of the first place the caught error `name` is turned into text in `block`, when nothing else keeps the error: no `cause`,
 * no log call, no `throw`, no helper (`describeFailure(err)`, `rootCauseLine(err)`, `errorText(err)`), no other use of it as a value.
 * Reading a property (`err.code`) or testing its class (`err instanceof Foo`) does not keep it.
 */
function textWithoutError(block: string, name: string): number {
  let first = -1;
  let rest = block;
  for (const re of textReads(name)) {
    for (const m of block.matchAll(re)) if (first < 0 || m.index < first) first = m.index;
    rest = rest.replace(re, (m) => " ".repeat(m.length));
  }
  if (first < 0) return -1;
  const n = name.replace(/\$/g, "\\$");
  rest = rest
    .replace(new RegExp(`\\(\\s*${n}\\s+as\\s+[^)]*\\)\\s*\\??\\.\\w+`, "g"), " ")
    .replace(new RegExp(`(?<![\\w$.])${n}\\s*(?:\\??\\.\\s*[A-Za-z_$]|\\[|\\s+instanceof\\b)`, "g"), " ");
  const kept = new RegExp(`(?<![\\w$.])${n}(?![\\w$])`).test(rest);
  return kept ? -1 : first;
}

const lineAt = (src: string, index: number): number => src.slice(0, index).split("\n").length;

export function scanSource(_fileName: string, source: string): Finding[] {
  const masked = mask(source);
  const lines = source.split("\n");
  const findings: Finding[] = [];
  const say = (rule: Finding["rule"], index: number): void => {
    const line = lineAt(source, index);
    findings.push({ rule, line, text: (lines[line - 1] ?? "").trim().slice(0, 140) });
  };
  const lineStart = (index: number): number => source.lastIndexOf("\n", index - 1) + 1;
  /** `expected: <reason>` between the line before `from` and `to`. */
  const justified = (from: number, to: number): boolean => {
    const before = source.lastIndexOf("\n", lineStart(from) - 2) + 1;
    const eol = source.indexOf("\n", to);
    return EXPECTED.test(source.slice(Math.max(0, before), eol < 0 ? source.length : eol)); // the line before, up to the end of the line it ends on
  };
  /** A rejection handler written as an arrow function (`(err) => ...`, the argument of `.catch` or the second of `.then`); a function passed by name handles the error itself. */
  const handler = (args: string, at: number, end: number): void => {
    const arrow = /^\s*(?:async\s+)?(?:\(\s*([A-Za-z_$][\w$]*)?[^)]*\)|([A-Za-z_$][\w$]*))\s*=>([\s\S]*)$/.exec(args);
    if (!arrow) return;
    const param = arrow[1] ?? arrow[2];
    const used = param !== undefined && new RegExp(`(?<![\\w$.])${param.replace(/\$/g, "\\$")}(?![\\w$])`).test(arrow[3] ?? "");
    if (justified(at, end)) return;
    if (!used) say("swallowing-promise-catch", at);
    else if (textWithoutError(arrow[3] ?? "", param as string) >= 0) say("error-text-in-message", at);
  };
  for (const m of masked.matchAll(/\.then\s*\(/g)) {
    // `.then(onFulfilled, onRejected)`: the second argument is a rejection handler too
    const open = m.index + m[0].length - 1;
    const end = closing(masked, open);
    if (end < 0) continue;
    const second = topLevelArguments(masked.slice(open, end))[1];
    if (second !== undefined) handler(second, m.index, end);
  }
  for (const m of masked.matchAll(/\bcatch\b/g)) {
    const at = m.index;
    let p = at + 5;
    while (/\s/.test(masked[p] ?? "")) p++;
    if (masked[at - 1] === ".") {
      // a promise's `.catch(handler)`
      if (masked[p] !== "(") continue;
      const end = closing(masked, p);
      if (end < 0) continue;
      handler(masked.slice(p + 1, end), at, end);
      continue;
    }
    // a `catch (name) { ... }` or `catch { ... }` clause
    let name: string | undefined;
    if (masked[p] === "(") {
      const end = closing(masked, p);
      name = /^\s*([A-Za-z_$][\w$]*)/.exec(masked.slice(p + 1, end))?.[1];
      p = end + 1;
      while (/\s/.test(masked[p] ?? "")) p++;
    }
    if (masked[p] !== "{") continue;
    const end = closing(masked, p);
    if (end < 0) continue;
    const block = masked.slice(p + 1, end);
    if (justified(at, end)) continue;
    const mentioned = name !== undefined && new RegExp(`(?<![\\w$.])${name.replace(/\$/g, "\\$")}(?![\\w$])`).test(block);
    if (!mentioned) say("unused-catch", at);
    else {
      const text = name === undefined ? -1 : textWithoutError(block, name);
      if (text >= 0) say("error-text-in-message", p + 1 + text);
      for (const made of block.matchAll(/\bnew\s+([A-Za-z_$][\w$.]*(?:Error|Failed|Failure|Refused|Closed))\s*\(/g)) {
        const open = p + 1 + made.index + made[0].length - 1;
        const stop = closing(masked, open);
        const args = masked.slice(open, stop);
        // the cause is named (`{ cause }`, `{ cause: error }`), or the caught error is passed on as an argument of its own (`new LinkDecryptError(a, b, error)`)
        const passed = name !== undefined && topLevelArguments(args).includes(name);
        if (stop > 0 && !/\bcause\b/.test(args) && !passed) say("error-without-cause", open);
      }
    }
  }
  return findings.sort((a, b) => a.line - b.line);
}

/** Every finding of the repository, as `path:line rule: code`. */
export function scanRepository(repo: string = REPO): string[] {
  return scannedFiles(repo).flatMap((f) => scanSource(f, fs.readFileSync(f, "utf8")).map((x) => `${path.relative(repo, f)}:${String(x.line)} ${x.rule}: ${x.text}`));
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const found = scanRepository(path.resolve(process.argv[2] ?? REPO));
  for (const line of found) process.stdout.write(`${line}\n`);
  process.stderr.write(`${String(found.length)} finding(s)\n`);
  process.exitCode = found.length > 0 ? 1 : 0;
}
