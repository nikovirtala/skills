#!/usr/bin/env node
// Generates and serves the review page for a skill's eval runs: finds every
// run (a folder with outputs/, or the runs of a claude plugin eval result and
// their kept sandboxes) in the workspace, embeds its prompt, outputs
// and grading into viewer.html, and serves the page with a feedback endpoint
// that saves to <workspace>/feedback.json. Ported from skill-creator's
// eval-viewer/generate_review.py (Apache 2.0, changed: rewritten in Node; it
// no longer kills the process holding the port, and opens a browser only
// with --open; embedded data escapes "<" so an output can't close the page's
// script). viewer.html is upstream's, byte for byte.
//
//   node generate-review.mjs <workspace> [--port 3117] [--skill-name <name>]
//     [--previous-workspace <dir>] [--benchmark <benchmark.json>]
//     [--static <file.html>] [--open]
//
// Exits 1 when the workspace is missing or holds no runs, 2 on a usage error.
// Never prompts. Needs Node 22 or newer and nothing else. The functions are
// exported for generate-review.test.mjs (node --test).

import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

export const USAGE = `usage: generate-review.mjs <workspace> [options]

Builds the review page from every run folder (one holding outputs/) in the
workspace and serves it on 127.0.0.1, saving feedback to
<workspace>/feedback.json.

  --port, -p <n>               port (default 3117; a free one if it is taken)
  --skill-name, -n <name>      name in the header (default: the workspace's, less -workspace)
  --previous-workspace <dir>   the previous iteration, shown as context
  --benchmark <file>           benchmark.json for the Benchmark tab
  --static, -s <file>          write a standalone page instead of serving
  --open                       open the page in a browser
  --blind                      leave every grade out, for a blind calibration
  --help                       show this help`;

/** Files in outputs/ that are run metadata, not outputs. */
export const METADATA_FILES = new Set(["transcript.md", "user_notes.md", "metrics.json"]);

export const TEXT_EXTENSIONS = new Set([
  ".txt", ".md", ".json", ".csv", ".py", ".js", ".ts", ".tsx", ".jsx", ".yaml", ".yml", ".xml", ".html", ".css",
  ".sh", ".rb", ".go", ".rs", ".java", ".c", ".cpp", ".h", ".hpp", ".sql", ".r", ".toml",
]);
export const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp"]);

const MIME = {
  ".svg": "image/svg+xml",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
  ".json": "application/json",
  ".txt": "text/plain",
  ".html": "text/html",
  ".csv": "text/csv",
  ".zip": "application/zip",
};

export const mimeType = (path) => MIME[extname(path).toLowerCase()] ?? "application/octet-stream";

const readJson = (path) => {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null; // expected: a missing or half-written file is skipped, as upstream does
  }
};

/** One output file, embedded: text inline, images, PDFs and the rest as data URIs, xlsx as base64. */
export function embedFile(path) {
  const name = basename(path);
  const ext = extname(path).toLowerCase();
  let raw;
  try {
    raw = readFileSync(path);
  } catch {
    return { name, type: "error", content: "(Error reading file)" };
  }
  if (TEXT_EXTENSIONS.has(ext)) return { name, type: "text", content: raw.toString("utf8") };
  const b64 = raw.toString("base64");
  const mime = mimeType(path);
  if (IMAGE_EXTENSIONS.has(ext)) return { name, type: "image", mime, data_uri: `data:${mime};base64,${b64}` };
  if (ext === ".pdf") return { name, type: "pdf", data_uri: `data:${mime};base64,${b64}` };
  if (ext === ".xlsx") return { name, type: "xlsx", data_b64: b64 };
  return { name, type: "binary", mime, data_uri: `data:${mime};base64,${b64}` };
}

const isDir = (p) => {
  try {
    return statSync(p).isDirectory();
  } catch {
    return false; // expected: not there
  }
};

/** A run's prompt, outputs and grading, from eval_metadata.json, transcript.md and grading.json. */
export function buildRun(root, runDir) {
  let prompt = "";
  let evalId = null;
  for (const candidate of [join(runDir, "eval_metadata.json"), join(runDir, "..", "eval_metadata.json")]) {
    const meta = existsSync(candidate) ? readJson(candidate) : null;
    if (meta) {
      prompt = meta.prompt ?? "";
      evalId = meta.eval_id ?? null;
    }
    if (prompt) break;
  }
  if (!prompt) {
    for (const candidate of [join(runDir, "transcript.md"), join(runDir, "outputs", "transcript.md")]) {
      if (!existsSync(candidate)) continue;
      const m = readFileSync(candidate, "utf8").match(/## Eval Prompt\n\n([\s\S]*?)(?=\n##|$)/);
      if (m) prompt = m[1].trim();
      if (prompt) break;
    }
  }
  if (!prompt) prompt = "(No prompt found)";
  const id = relative(root, runDir).split(sep).join("-").replace(/[\\/]/g, "-");
  const outputsDir = join(runDir, "outputs");
  const outputs = isDir(outputsDir)
    ? readdirSync(outputsDir)
        .sort()
        .map((f) => join(outputsDir, f))
        .filter((f) => statSync(f).isFile() && !METADATA_FILES.has(basename(f)))
        .map(embedFile)
    : [];
  let grading = null;
  for (const candidate of [join(runDir, "grading.json"), join(runDir, "..", "grading.json")]) {
    grading = existsSync(candidate) ? readJson(candidate) : null;
    if (grading) break;
  }
  return { id, prompt, eval_id: evalId, outputs, grading };
}

const SKIP = new Set(["node_modules", ".git", "__pycache__", "skill", "inputs"]);

const listUnder = (dir, base = dir, out = []) => {
  for (const e of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const p = join(dir, e.name);
    if (e.isDirectory()) listUnder(p, base, out);
    else if (e.isFile()) out.push(p);
  }
  return out;
};

/**
 * A claude plugin eval iteration's runs, from its result document: each run's
 * prompt, its reply (the trace's last line), the files it wrote (in its kept
 * sandbox, <sandbox>/sealed/home/cwd), and its graders as expectations. A
 * sandbox claude plugin eval sealed is left sealed; the run shows how to open it.
 */
export function fromPluginEvalResult(result) {
  const runs = [];
  result.cases.forEach((c, index) => {
    const prompt = String(c.promptMarkdown ?? "").replace(/^---\n[\s\S]*?\n---\n/, "").trim() || "(No prompt found)";
    for (const [arm, config] of [["with", "with_skill"], ["without", "without_skill"]]) {
      (c.arms?.[arm] ?? []).forEach((run, i) => {
        const outputs = [];
        const sandbox = run.tracePath ? join(dirname(run.tracePath), "..") : null;
        if (run.tracePath && existsSync(run.tracePath)) {
          const last = readFileSync(run.tracePath, "utf8").trim().split("\n").reverse().map((l) => {
            try {
              return JSON.parse(l);
            } catch {
              return null; // a torn line at the end of a trace
            }
          }).find((e) => e?.type === "result");
          if (last?.result) outputs.push({ name: "reply.md", type: "text", content: last.result });
        }
        if (sandbox) {
          const cwd = join(sandbox, "sealed", "home", "cwd");
          try {
            for (const f of listUnder(cwd)) outputs.push({ ...embedFile(f), name: relative(cwd, f) });
          } catch {
            // expected: claude plugin eval seals what the plugin under test wrote
            if (existsSync(join(sandbox, "sealed"))) {
              outputs.push({ name: "sealed.txt", type: "text", content: `The files this run wrote are sealed in ${join(sandbox, "sealed")}. To look at them: chmod 700 ${sandbox} ${join(sandbox, "sealed")}, and run nothing, git included, inside it.` });
            }
          }
        }
        runs.push({
          id: `${c.name}-${config}-run-${i + 1}`,
          prompt,
          eval_id: index,
          outputs,
          grading: { expectations: (run.graders ?? []).filter((g) => g.scored !== false).map((g) => ({ text: g.name, passed: g.passed === true, evidence: g.explanation ?? "" })) },
        });
      });
    }
  });
  return runs;
}

/** A claude plugin eval result in the folder, or null. */
function pluginEvalResultIn(dir) {
  for (const f of ["result.json", "aggregate-result.json"]) {
    const doc = existsSync(join(dir, f)) ? readJson(join(dir, f)) : null;
    if (doc?.schemaVersion === 1 && Array.isArray(doc.cases)) return doc;
  }
  return null;
}

/**
 * Every run under the workspace, sorted by eval id (missing ids last), then
 * id. A folder holding a claude plugin eval result is read from it.
 */
export function findRuns(workspace) {
  const cli = pluginEvalResultIn(workspace);
  if (cli) return fromPluginEvalResult(cli);
  const runs = [];
  const walk = (dir) => {
    if (!isDir(dir)) return;
    if (isDir(join(dir, "outputs"))) {
      runs.push(buildRun(workspace, dir));
      return;
    }
    for (const child of readdirSync(dir).sort()) {
      if (!SKIP.has(child) && isDir(join(dir, child))) walk(join(dir, child));
    }
  };
  walk(workspace);
  const key = (r) => (r.eval_id ?? Number.POSITIVE_INFINITY);
  return runs.sort((a, b) => (key(a) === key(b) ? (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) : key(a) < key(b) ? -1 : 1));
}

/** The previous iteration's feedback and outputs, by run id. */
export function loadPreviousIteration(workspace) {
  const result = {};
  const feedback = {};
  const data = existsSync(join(workspace, "feedback.json")) ? readJson(join(workspace, "feedback.json")) : null;
  for (const r of data?.reviews ?? []) if (r?.run_id && String(r.feedback ?? "").trim()) feedback[r.run_id] = r.feedback;
  for (const run of findRuns(workspace)) result[run.id] = { feedback: feedback[run.id] ?? "", outputs: run.outputs };
  for (const [id, fb] of Object.entries(feedback)) if (!(id in result)) result[id] = { feedback: fb, outputs: [] };
  return result;
}

export const TEMPLATE = join(import.meta.dirname, "viewer.html");

/**
 * The runs with their grading removed, for a blind judgement: the person
 * calibrating the grader sees the outputs only. viewer.html already renders a
 * run without grading.
 */
export const blind = (runs) => runs.map((r) => ({ ...r, grading: null }));

/** The standalone page: viewer.html with the runs embedded. */
export function generateHtml(runs, skillName, previous = null, benchmark = null) {
  const template = readFileSync(TEMPLATE, "utf8");
  const previousFeedback = {};
  const previousOutputs = {};
  for (const [id, d] of Object.entries(previous ?? {})) {
    if (d.feedback) previousFeedback[id] = d.feedback;
    if (d.outputs?.length) previousOutputs[id] = d.outputs;
  }
  const embedded = { skill_name: skillName, runs, previous_feedback: previousFeedback, previous_outputs: previousOutputs };
  if (benchmark) embedded.benchmark = benchmark;
  const json = JSON.stringify(embedded).replace(/</g, "\\u003c");
  return template.replace("/*__EMBEDDED_DATA__*/", () => `const EMBEDDED_DATA = ${json};`);
}

/** The HTTP handler: the page on / (rebuilt on each load), feedback on /api/feedback. */
export function handler({ workspace, skillName, feedbackPath, previous, benchmarkPath, hideGrades = false }) {
  return (req, res) => {
    const send = (status, type, body) => {
      const buf = Buffer.from(body);
      res.writeHead(status, { "Content-Type": type, "Content-Length": buf.length });
      res.end(buf);
    };
    if (req.method === "GET" && (req.url === "/" || req.url === "/index.html")) {
      const benchmark = !hideGrades && benchmarkPath && existsSync(benchmarkPath) ? readJson(benchmarkPath) : null;
      const runs = findRuns(workspace);
      send(200, "text/html; charset=utf-8", generateHtml(hideGrades ? blind(runs) : runs, skillName, previous, benchmark));
    } else if (req.method === "GET" && req.url === "/api/feedback") {
      send(200, "application/json", existsSync(feedbackPath) ? readFileSync(feedbackPath) : "{}");
    } else if (req.method === "POST" && req.url === "/api/feedback") {
      const chunks = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        try {
          const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
          if (!data || typeof data !== "object" || Array.isArray(data) || !("reviews" in data)) {
            throw new Error("Expected JSON object with 'reviews' key");
          }
          writeFileSync(feedbackPath, JSON.stringify(data, null, 2) + "\n");
          send(200, "application/json", '{"ok":true}');
        } catch (error) {
          send(500, "application/json", JSON.stringify({ error: error.message }));
        }
      });
    } else {
      send(404, "text/plain", "Not found");
    }
  };
}

function openBrowser(url) {
  const [cmd, args] =
    process.platform === "darwin" ? ["open", [url]] : process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] : ["xdg-open", [url]];
  const child = spawn(cmd, args, { stdio: "ignore", detached: true });
  child.on("error", (error) => console.error(`generate-review: could not open a browser (${cmd}): ${error.message}; open ${url} yourself`));
  child.unref();
}

function main() {
  let opt;
  try {
    opt = parseArgs({
      allowPositionals: true,
      options: {
        port: { type: "string", short: "p", default: "3117" },
        "skill-name": { type: "string", short: "n" },
        "previous-workspace": { type: "string" },
        benchmark: { type: "string" },
        static: { type: "string", short: "s" },
        open: { type: "boolean" },
        blind: { type: "boolean" },
        help: { type: "boolean", short: "h" },
      },
    });
  } catch (error) {
    console.error(`generate-review: ${error.message}\n${USAGE}`);
    process.exit(2);
  }
  if (opt.values.help) {
    console.log(USAGE);
    return;
  }
  const [ws, ...extra] = opt.positionals;
  const port = Number(opt.values.port);
  if (!ws || extra.length || !Number.isInteger(port) || port < 0 || port > 65535) {
    console.error(USAGE);
    process.exit(2);
  }
  const workspace = resolve(ws);
  if (!isDir(workspace)) {
    console.error(`generate-review: ${workspace} is not a directory`);
    process.exit(1);
  }
  // --blind leaves out every grade and the benchmark, so a calibration judges the outputs alone.
  const found = findRuns(workspace);
  const runs = opt.values.blind ? blind(found) : found;
  if (!runs.length) {
    console.error(`generate-review: no runs found in ${workspace} (a run is a folder holding outputs/)`);
    process.exit(1);
  }
  const skillName = opt.values["skill-name"] ?? basename(workspace).replace("-workspace", "");
  const feedbackPath = join(workspace, "feedback.json");
  const previous = opt.values["previous-workspace"] ? loadPreviousIteration(resolve(opt.values["previous-workspace"])) : {};
  const benchmarkPath = opt.values.benchmark && !opt.values.blind ? resolve(opt.values.benchmark) : null;

  if (opt.values.static) {
    const benchmark = benchmarkPath && existsSync(benchmarkPath) ? readJson(benchmarkPath) : null;
    mkdirSync(dirname(resolve(opt.values.static)), { recursive: true });
    writeFileSync(opt.values.static, generateHtml(runs, skillName, previous, benchmark));
    console.log(`static viewer written to ${opt.values.static}`);
    return;
  }

  const server = createServer(handler({ workspace, skillName, feedbackPath, previous, benchmarkPath, hideGrades: Boolean(opt.values.blind) }));
  const listen = (p) =>
    server.listen(p, "127.0.0.1", () => {
      const url = `http://localhost:${server.address().port}`;
      console.log(`eval viewer: ${url}\n  workspace: ${workspace}\n  feedback:  ${feedbackPath}`);
      if (Object.keys(previous).length) console.log(`  previous:  ${opt.values["previous-workspace"]} (${Object.keys(previous).length} runs)`);
      if (benchmarkPath) console.log(`  benchmark: ${benchmarkPath}`);
      console.log("  stop with Ctrl+C");
      if (opt.values.open) openBrowser(url);
    });
  server.once("error", (error) => {
    if (error.code !== "EADDRINUSE") throw error;
    console.error(`generate-review: port ${port} is taken; using a free one`);
    listen(0);
  });
  listen(port);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
