#!/usr/bin/env node
// Builds board.json for the delivery board (index.html beside it) from the
// repository's issue log and its pull requests.
//
//   node build-board.mjs --title "Mirror to Map delivery" \
//     [--out docs/delivery] [--design docs/design.md] [--plan docs/plan.md] \
//     [--repo owner/name] [--issues-root docs/issues]
//
// Conventions it reads (the plan-work skill writes issues this way):
//   - a phase is an issue titled "Phase <id>: <name>". Its Goal is the phase's
//     intro, its "Done when" the gate, its Notes a note shown on the roadmap.
//     Label "cutover" marks the phase that changes what users see, "parallel"
//     one that may run beside the others.
//   - a task is an issue part-of a phase, titled "<phase>.<n> <what changes>",
//     for example "2.3 Import the caches". Requirement ids such as PL-3 or Q-1
//     are read from its Goal and Notes.
//   - a pull request belongs to a task when its branch has "/<id>-" in it or
//     its title has "(<id>)", as in "platform/2.3-caches" or "feat(2.3): ...".
//
// Needs Node 24 or newer, the issues CLI (ISSUES_CMD, default "npx --no-install issues")
// and, for pull requests, the GitHub CLI signed in. Without gh the board is
// built from the issues alone.
//
// The functions are exported for build-board.test.mjs (node --test).

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

export const PHASE = /^Phase\s+(\S+?):\s*(.+)$/;
export const TASK = /^(\d+\.\d+)\s+(.+)$/;
const REQ = /\b[A-Z][A-Z0-9]{0,7}-\d+\b/g;

/** The `## ` sections of an issue body, keyed by lower-case heading, each on one line. */
export function parseSections(markdown) {
  const out = {};
  let key = null;
  for (const line of markdown.split("\n")) {
    const h = line.match(/^##\s+(.+?)\s*$/);
    if (h) {
      key = h[1].toLowerCase();
      out[key] = "";
    } else if (key) out[key] += `${line}\n`;
  }
  for (const k of Object.keys(out)) out[k] = out[k].trim().replace(/\s*\n\s*/g, " ");
  return out;
}

/** Orders ids such as "0", "1.2" and "1.10" numerically, part by part. */
export function compareIds(a, b) {
  const x = a.split(".").map(Number);
  const y = b.split(".").map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  }
  return 0;
}

/** The pull requests of task `id`: its branch has "/<id>-" (or ends "/<id>"), or its title has "(<id>)". */
export function prsForTask(prs, id) {
  const quoted = id.replace(/[.]/g, "\\.");
  const branch = new RegExp(`/${quoted}(-|$)`);
  const title = new RegExp(`\\(${quoted}\\)`);
  return prs.filter((p) => branch.test(p.head) || title.test(p.title)).sort((a, b) => a.number - b.number);
}

/** A task's state on the board, from its issue and its pull requests. */
export function taskStatus(issue, prs) {
  if (issue.labels.includes("deferred")) return "deferred";
  if (issue.state === "closed") return issue.resolution === "done" ? "done" : "deferred";
  if (prs.some((p) => p.state === "open")) return "in_review";
  if (prs.some((p) => p.state === "merged")) return "built";
  if (issue.state === "in-progress") return "in_progress";
  return "todo";
}

const firstSentence = (s) => (s.match(/^(.+?[.!?])(\s|$)/)?.[1] ?? s).replace(/[.]$/, "");

/**
 * The board document. `list` is `issues list --all --json`, `prs` the repository's pull
 * requests ({number, state: open|closed|merged, mergedAt, head, title, url}), `readBody`
 * returns an issue's markdown (or "") and `source` goes into the document as it is.
 */
export function buildBoard({ title, list, prs, readBody, blob, source }) {
  if (list.format !== "issues-list/v1") throw new Error(`unexpected issues output format ${list.format}`);
  const sectionsOf = (issue) => parseSections(readBody(issue) ?? "");
  const phaseIssues = list.issues.filter((i) => PHASE.test(i.title));
  if (phaseIssues.length === 0) throw new Error('no phase issues found; titles must start "Phase <id>: "');

  const phases = phaseIssues
    .map((pi) => {
      const [, id, name] = pi.title.match(PHASE);
      const s = sectionsOf(pi);
      const tasks = list.issues
        .filter((i) => i.parent === pi.id && TASK.test(i.title))
        .map((i) => {
          const [, tid, text] = i.title.match(TASK);
          const ts = sectionsOf(i);
          const taskPrs = prsForTask(prs, tid);
          const status = taskStatus(i, taskPrs);
          const reqs = [...new Set(`${ts.goal ?? ""} ${ts.notes ?? ""}`.match(REQ) ?? [])];
          return {
            id: tid,
            text: ts.goal ? `**${text}.** ${ts.goal}` : text,
            doneWhen: ts["done when"] ?? "",
            status,
            statusNote:
              status === "done"
                ? `Closed ${i.closed_at?.slice(0, 10)}`
                : i.assignees.length
                  ? `Assigned to ${i.assignees.join(", ")}`
                  : null,
            date: i.closed_at?.slice(0, 10) ?? null,
            issue: i.display,
            issueUrl: i.body_path ? blob(i.body_path) : null,
            prs: taskPrs,
            reqs: [...reqs, ...i.implements],
          };
        })
        .sort((a, b) => compareIds(a.id, b.id));
      const met = pi.state === "closed" && pi.resolution === "done";
      return {
        id,
        name,
        short: name,
        intro: s.goal ?? "",
        notes: [],
        note: s.notes || null,
        cutover: pi.labels.includes("cutover"),
        parallel: pi.labels.includes("parallel"),
        tasks,
        gate: {
          id,
          met,
          metNote: met ? `met ${pi.closed_at?.slice(0, 10)}` : null,
          text: s["done when"] ?? "",
          short: firstSentence(s["done when"] ?? ""),
        },
      };
    })
    .sort((a, b) => compareIds(a.id, b.id));

  const ids = phases.flatMap((p) => p.tasks.map((t) => t.id));
  const openPrs = prs.filter((p) => p.state === "open" && ids.some((id) => prsForTask([p], id).length > 0));
  return { title, source, openPrs, phases };
}

/** owner/name from a GitHub remote URL, or null. */
export function repoFromUrl(url) {
  return url.match(/github\.com[:/](.+?\/.+?)(?:\.git)?$/)?.[1] ?? null;
}

/** One pull request from the REST API, in the board's shape. */
export function toPr(p) {
  return {
    number: p.number,
    state: p.merged_at ? "merged" : p.state,
    mergedAt: p.merged_at ?? null,
    head: p.head,
    title: p.title,
    url: p.url,
  };
}

// --- the command ----------------------------------------------------------

function main() {
  const { values: opt } = parseArgs({
    options: {
      title: { type: "string" },
      out: { type: "string", default: "docs/delivery" },
      design: { type: "string" },
      plan: { type: "string" },
      repo: { type: "string" },
      "issues-root": { type: "string" },
    },
  });
  const fail = (msg) => {
    console.error(`build-board: ${msg}`);
    process.exit(2);
  };
  if (!opt.title) fail('--title is required, for example --title "Mirror to Map delivery"');
  const run = (cmd, args) => execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

  const commit = run("git", ["rev-parse", "--short", "HEAD"]).trim();
  const remote = opt.repo ? null : run("git", ["remote", "get-url", "origin"]).trim();
  const repo = opt.repo ?? repoFromUrl(remote);
  if (!repo) fail(`can't read owner/name from the origin remote (${remote}); pass --repo`);
  const blob = (path) => `https://github.com/${repo}/blob/${commit}/${path}`;

  const [cmd, ...args] = (process.env.ISSUES_CMD ?? "npx --no-install issues").split(" ");
  const rootArgs = opt["issues-root"] ? ["--root", opt["issues-root"]] : [];
  let list;
  try {
    list = JSON.parse(run(cmd, [...args, "list", "--all", "--json", ...rootArgs]));
  } catch (error) {
    fail(`issues list failed: ${error.stderr || error.message}`);
  }
  const readBody = (issue) => {
    if (!issue.body_path) return "";
    const path = [issue.body_path, join(list.root ?? ".", issue.body_path)].find((p) => existsSync(p));
    return path ? readFileSync(path, "utf8") : "";
  };

  let prs = [];
  try {
    const out = run("gh", [
      "api", "--paginate", `repos/${repo}/pulls?state=all&per_page=100`,
      "--jq", ".[] | {number, state, merged_at, head: .head.ref, title, url: .html_url}",
    ]);
    prs = out.split("\n").filter(Boolean).map((l) => toPr(JSON.parse(l)));
  } catch (error) {
    console.error(`build-board: no pull requests read (${(error.stderr || error.message).trim()}); building from issues alone`);
  }

  const source = {
    repo,
    commit,
    builtAt: new Date().toISOString(),
    planUrl: opt.plan ? blob(opt.plan) : null,
    designUrl: opt.design ? blob(opt.design) : null,
    docsBase: blob(`${relative(".", dirname(opt.plan ?? opt.design ?? join(opt.out, "x")))}/`),
  };
  let board;
  try {
    board = buildBoard({ title: opt.title, list, prs, readBody, blob, source });
  } catch (error) {
    fail(error.message);
  }
  mkdirSync(opt.out, { recursive: true });
  writeFileSync(join(opt.out, "board.json"), `${JSON.stringify(board, null, 1)}\n`);
  const n = board.phases.reduce((a, p) => a + p.tasks.length, 0);
  console.log(
    `build-board: ${board.phases.length} phases, ${n} tasks, ${board.openPrs.length} open pull requests -> ${join(opt.out, "board.json")}`,
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
