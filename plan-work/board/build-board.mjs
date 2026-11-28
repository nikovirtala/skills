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
//   - a task is an issue part-of a phase, titled "<id> <what changes>", for
//     example "2.3 Import the caches". Requirement ids such as PL-3 or Q-1 are
//     read from its Goal and Notes.
//   - a pull request belongs to a task when its branch has "/<id>-" in it or
//     its title has "(<id>)", as in "platform/2.3-caches" or "feat(2.3): ...".
//
// Needs Node 24, the issues CLI (ISSUES_CMD, default "npx --no-install issues")
// and, for pull requests, the GitHub CLI signed in. Without gh the board is
// built from the issues alone.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { parseArgs } from "node:util";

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
if (!opt.title) fail("--title is required, for example --title \"Mirror to Map delivery\"");

const run = (cmd, args) => execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
function fail(msg) {
  console.error(`build-board: ${msg}`);
  process.exit(2);
}

// --- the repository -------------------------------------------------------

const commit = run("git", ["rev-parse", "--short", "HEAD"]).trim();
const repo = opt.repo ?? repoFromRemote();
function repoFromRemote() {
  const url = run("git", ["remote", "get-url", "origin"]).trim();
  const m = url.match(/github\.com[:/](.+?\/.+?)(?:\.git)?$/);
  if (!m) fail(`can't read owner/name from the origin remote (${url}); pass --repo`);
  return m[1];
}
const blob = (path) => `https://github.com/${repo}/blob/${commit}/${path}`;

// --- the issues -----------------------------------------------------------

const [issuesCmd, ...issuesArgs] = (process.env.ISSUES_CMD ?? "npx --no-install issues").split(" ");
const rootArgs = opt["issues-root"] ? ["--root", opt["issues-root"]] : [];
let list;
try {
  list = JSON.parse(run(issuesCmd, [...issuesArgs, "list", "--all", "--json", ...rootArgs]));
} catch (error) {
  fail(`issues list failed: ${error.stderr || error.message}`);
}
if (list.format !== "issues-list/v1") fail(`unexpected issues output format ${list.format}`);

function sections(issue) {
  if (!issue.body_path) return {};
  const candidates = [issue.body_path, join(list.root ?? ".", issue.body_path)];
  const path = candidates.find((p) => existsSync(p));
  if (!path) return {};
  const out = {};
  let key = null;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const h = line.match(/^##\s+(.+?)\s*$/);
    if (h) {
      key = h[1].toLowerCase();
      out[key] = "";
    } else if (key) out[key] += `${line}\n`;
  }
  for (const k of Object.keys(out)) out[k] = out[k].trim().replace(/\s*\n\s*/g, " ");
  return out;
}

const PHASE = /^Phase\s+(\S+?):\s*(.+)$/;
const TASK = /^(\d+\.\d+[a-z]?)\s+(.+)$/;
const REQ = /\b[A-Z][A-Z0-9]{0,7}-\d+\b/g;
const numeric = (id) => id.split(/[.]/).map((p) => Number.parseInt(p, 10) + (/[a-z]$/.test(p) ? 0.1 * (p.at(-1).charCodeAt(0) - 96) : 0));
const byId = (a, b) => {
  const x = numeric(a.id), y = numeric(b.id);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
};
const firstSentence = (s) => (s.match(/^(.+?[.!?])(\s|$)/)?.[1] ?? s).replace(/[.]$/, "");

const phaseIssues = list.issues.filter((i) => PHASE.test(i.title));
if (phaseIssues.length === 0) fail('no phase issues found; titles must start "Phase <id>: "');

// --- the pull requests ----------------------------------------------------

let prs = [];
try {
  const out = run("gh", [
    "api", "--paginate", `repos/${repo}/pulls?state=all&per_page=100`,
    "--jq", ".[] | {number, state, merged_at, head: .head.ref, title, url: .html_url}",
  ]);
  prs = out.split("\n").filter(Boolean).map((l) => JSON.parse(l)).map((p) => ({
    number: p.number,
    state: p.merged_at ? "merged" : p.state,
    mergedAt: p.merged_at,
    head: p.head,
    title: p.title,
    url: p.url,
  }));
} catch (error) {
  console.error(`build-board: no pull requests read (${(error.stderr || error.message).trim()}); building from issues alone`);
}
const esc = (s) => s.replace(/[.]/g, "\\.");
const prsFor = (id) =>
  prs
    .filter((p) => new RegExp(`/${esc(id)}(-|$)`).test(p.head) || new RegExp(`\\(${esc(id)}\\)`).test(p.title))
    .sort((a, b) => a.number - b.number);

// --- status ---------------------------------------------------------------

function status(issue, taskPrs) {
  const dropped = issue.state === "closed" && issue.resolution !== "done";
  if (issue.labels.includes("deferred") || dropped) return "deferred";
  if (issue.state === "closed") return "done";
  if (taskPrs.some((p) => p.state === "open")) return "in_review";
  if (taskPrs.some((p) => p.state === "merged")) return "built";
  if (issue.state === "in-progress") return "in_progress";
  return "todo";
}

// --- assemble -------------------------------------------------------------

const phases = phaseIssues
  .map((pi) => {
    const [, id, name] = pi.title.match(PHASE);
    const s = sections(pi);
    const tasks = list.issues
      .filter((i) => i.parent === pi.id && TASK.test(i.title))
      .map((i) => {
        const [, tid, text] = i.title.match(TASK);
        const ts = sections(i);
        const taskPrs = prsFor(tid);
        const st = status(i, taskPrs);
        const reqs = [...new Set(`${ts.goal ?? ""} ${ts.notes ?? ""}`.match(REQ) ?? [])];
        return {
          id: tid,
          text: ts.goal ? `**${text}.** ${ts.goal}` : text,
          doneWhen: ts["done when"] ?? "",
          status: st,
          statusNote: st === "done" ? `Closed ${i.closed_at?.slice(0, 10)}` : i.assignees.length ? `Assigned to ${i.assignees.join(", ")}` : null,
          date: i.closed_at?.slice(0, 10) ?? null,
          issue: i.display,
          issueUrl: i.body_path ? blob(i.body_path) : null,
          prs: taskPrs,
          reqs: [...reqs, ...i.implements],
        };
      })
      .sort(byId);
    const met = pi.state === "closed" && pi.resolution === "done";
    return {
      id,
      name,
      short: `${name}`,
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
  .sort(byId);

const taskIds = new Set(phases.flatMap((p) => p.tasks.map((t) => t.id)));
const openPrs = prs
  .filter((p) => p.state === "open" && [...taskIds].some((id) => prsFor(id).includes(p)))
  .map(({ number, state, mergedAt, head, title, url }) => ({ number, state, mergedAt, head, title, url }));

const outDir = opt.out;
mkdirSync(outDir, { recursive: true });
const board = {
  title: opt.title,
  source: {
    repo,
    commit,
    builtAt: new Date().toISOString(),
    planUrl: opt.plan ? blob(opt.plan) : null,
    designUrl: opt.design ? blob(opt.design) : null,
    docsBase: blob(`${relative(".", dirname(opt.plan ?? opt.design ?? join(outDir, "x")))}/`),
  },
  openPrs,
  phases,
};
writeFileSync(join(outDir, "board.json"), `${JSON.stringify(board, null, 1)}\n`);
const n = phases.reduce((a, p) => a + p.tasks.length, 0);
console.log(`build-board: ${phases.length} phases, ${n} tasks, ${openPrs.length} open pull requests -> ${join(outDir, "board.json")}`);
