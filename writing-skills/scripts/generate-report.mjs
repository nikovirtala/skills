#!/usr/bin/env node
// Generates the HTML report of a description rewrite: one row per description
// tried, with a tick or a cross per query, training and validation queries
// apart. Ported from skill-creator's scripts/generate_report.py (Apache 2.0,
// changed: rewritten in Node; it reads trigger-eval.mjs's rewrite history,
// whose fields keep upstream's names).
//
//   node generate-report.mjs <history.json | -> [-o <file.html>] [--skill-name <name>]
//
// Exits 2 on a usage error, 1 when the input can't be read. Never prompts.
// Needs Node 22 or newer and nothing else. The functions are exported for
// generate-report.test.mjs (node --test).

import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

export const USAGE = `usage: generate-report.mjs <history.json | -> [-o <file.html>] [--skill-name <name>]

Writes the HTML report of a description rewrite to <file.html>, or to stdout.
The input holds history[] (each with iteration, description, train_results and
test_results), original_description, best_description and best_score.

  -o, --output <file>   write the page here (default: stdout)
  --skill-name <name>   name in the title
  --help                show this help`;

/** HTML-escapes text, as Python's html.escape does (quotes included). */
export const escapeHtml = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");

/** Correct runs and total runs over results: triggers count for positives, non-triggers for negatives. */
export function aggregateRuns(results) {
  let correct = 0;
  let total = 0;
  for (const r of results) {
    const runs = r.runs ?? 0;
    const triggers = r.triggers ?? 0;
    total += runs;
    correct += (r.should_trigger ?? true) ? triggers : runs - triggers;
  }
  return [correct, total];
}

/** The score's colour class: good at 0.8 or more, ok at 0.5 or more, else bad. */
export function scoreClass(correct, total) {
  if (total > 0) {
    const ratio = correct / total;
    if (ratio >= 0.8) return "score-good";
    if (ratio >= 0.5) return "score-ok";
  }
  return "score-bad";
}

const STYLE = `    <style>
        body {
            font-family: 'Lora', Georgia, serif;
            max-width: 100%;
            margin: 0 auto;
            padding: 20px;
            background: #faf9f5;
            color: #141413;
        }
        h1 { font-family: 'Poppins', sans-serif; color: #141413; }
        .explainer {
            background: white;
            padding: 15px;
            border-radius: 6px;
            margin-bottom: 20px;
            border: 1px solid #e8e6dc;
            color: #b0aea5;
            font-size: 0.875rem;
            line-height: 1.6;
        }
        .summary {
            background: white;
            padding: 15px;
            border-radius: 6px;
            margin-bottom: 20px;
            border: 1px solid #e8e6dc;
        }
        .summary p { margin: 5px 0; }
        .best { color: #788c5d; font-weight: bold; }
        .table-container {
            overflow-x: auto;
            width: 100%;
        }
        table {
            border-collapse: collapse;
            background: white;
            border: 1px solid #e8e6dc;
            border-radius: 6px;
            font-size: 12px;
            min-width: 100%;
        }
        th, td {
            padding: 8px;
            text-align: left;
            border: 1px solid #e8e6dc;
            white-space: normal;
            word-wrap: break-word;
        }
        th {
            font-family: 'Poppins', sans-serif;
            background: #141413;
            color: #faf9f5;
            font-weight: 500;
        }
        th.test-col {
            background: #6a9bcc;
        }
        th.query-col { min-width: 200px; }
        td.description {
            font-family: monospace;
            font-size: 11px;
            word-wrap: break-word;
            max-width: 400px;
        }
        td.result {
            text-align: center;
            font-size: 16px;
            min-width: 40px;
        }
        td.test-result {
            background: #f0f6fc;
        }
        .pass { color: #788c5d; }
        .fail { color: #c44; }
        .rate {
            font-size: 9px;
            color: #b0aea5;
            display: block;
        }
        tr:hover { background: #faf9f5; }
        .score {
            display: inline-block;
            padding: 2px 6px;
            border-radius: 4px;
            font-weight: bold;
            font-size: 11px;
        }
        .score-good { background: #eef2e8; color: #788c5d; }
        .score-ok { background: #fef3c7; color: #d97706; }
        .score-bad { background: #fceaea; color: #c44; }
        .train-label { color: #b0aea5; font-size: 10px; }
        .test-label { color: #6a9bcc; font-size: 10px; font-weight: bold; }
        .best-row { background: #f5f8f2; }
        th.positive-col { border-bottom: 3px solid #788c5d; }
        th.negative-col { border-bottom: 3px solid #c44; }
        th.test-col.positive-col { border-bottom: 3px solid #788c5d; }
        th.test-col.negative-col { border-bottom: 3px solid #c44; }
        .legend { font-family: 'Poppins', sans-serif; display: flex; gap: 20px; margin-bottom: 10px; font-size: 13px; align-items: center; }
        .legend-item { display: flex; align-items: center; gap: 6px; }
        .legend-swatch { width: 16px; height: 16px; border-radius: 3px; display: inline-block; }
        .swatch-positive { background: #141413; border-bottom: 3px solid #788c5d; }
        .swatch-negative { background: #141413; border-bottom: 3px solid #c44; }
        .swatch-test { background: #6a9bcc; }
        .swatch-train { background: #141413; }
    </style>
`;

const EXPLAINER = `    <div class="explainer">
        <strong>Optimizing your skill's description.</strong> This page updates automatically as Claude tests different versions of your skill's description. Each row is an iteration — a new description attempt. The columns show test queries: green checkmarks mean the skill triggered correctly (or correctly didn't trigger), red crosses mean it got it wrong. The "Train" score shows performance on queries used to improve the description; the "Test" score shows performance on held-out queries the optimizer hasn't seen. When it's done, Claude will apply the best-performing description to your skill.
    </div>
`;

/** The report page. With autoRefresh, it reloads every 5 seconds. */
export function generateHtml(data, { autoRefresh = false, skillName = "" } = {}) {
  const history = data.history ?? [];
  const titlePrefix = skillName ? escapeHtml(`${skillName} — `) : "";
  const trainQueries = [];
  const testQueries = [];
  if (history.length) {
    for (const r of history[0].train_results ?? history[0].results ?? []) trainQueries.push({ query: r.query, should_trigger: r.should_trigger ?? true });
    for (const r of history[0].test_results ?? []) testQueries.push({ query: r.query, should_trigger: r.should_trigger ?? true });
  }
  const refreshTag = autoRefresh ? '    <meta http-equiv="refresh" content="5">\n' : "";
  const parts = [
    `<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
${refreshTag}    <title>${titlePrefix}Skill Description Optimization</title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@500;600&family=Lora:wght@400;500&display=swap" rel="stylesheet">
${STYLE}</head>
<body>
    <h1>${titlePrefix}Skill Description Optimization</h1>
${EXPLAINER}`,
  ];
  const na = (v) => escapeHtml(v ?? "N/A");
  parts.push(`
    <div class="summary">
        <p><strong>Original:</strong> ${na(data.original_description)}</p>
        <p class="best"><strong>Best:</strong> ${na(data.best_description)}</p>
        <p><strong>Best Score:</strong> ${data.best_score ?? "N/A"} ${data.best_test_score ? "(test)" : "(train)"}</p>
        <p><strong>Iterations:</strong> ${data.iterations_run ?? 0} | <strong>Train:</strong> ${data.train_size ?? "?"} | <strong>Test:</strong> ${data.test_size ?? "?"}</p>
    </div>
`);
  parts.push(`
    <div class="legend">
        <span style="font-weight:600">Query columns:</span>
        <span class="legend-item"><span class="legend-swatch swatch-positive"></span> Should trigger</span>
        <span class="legend-item"><span class="legend-swatch swatch-negative"></span> Should NOT trigger</span>
        <span class="legend-item"><span class="legend-swatch swatch-train"></span> Train</span>
        <span class="legend-item"><span class="legend-swatch swatch-test"></span> Test</span>
    </div>
`);
  parts.push(`
    <div class="table-container">
    <table>
        <thead>
            <tr>
                <th>Iter</th>
                <th>Train</th>
                <th>Test</th>
                <th class="query-col">Description</th>
`);
  const polarity = (q) => (q.should_trigger ? "positive-col" : "negative-col");
  for (const q of trainQueries) parts.push(`                <th class="${polarity(q)}">${escapeHtml(q.query)}</th>\n`);
  for (const q of testQueries) parts.push(`                <th class="test-col ${polarity(q)}">${escapeHtml(q.query)}</th>\n`);
  parts.push(`            </tr>
        </thead>
        <tbody>
`);
  const trainPassed = (h) => h.train_passed ?? h.passed ?? 0;
  let bestIter = null;
  if (history.length) {
    const score = testQueries.length ? (h) => h.test_passed ?? 0 : trainPassed;
    bestIter = history.reduce((best, h) => (score(h) > score(best) ? h : best)).iteration;
  }
  for (const h of history) {
    const iteration = h.iteration ?? "?";
    const trainResults = h.train_results ?? h.results ?? [];
    const testResults = h.test_results ?? [];
    const trainBy = new Map(trainResults.map((r) => [r.query, r]));
    const testBy = new Map(testResults.map((r) => [r.query, r]));
    const [trainCorrect, trainRuns] = aggregateRuns(trainResults);
    const [testCorrect, testRuns] = aggregateRuns(testResults);
    parts.push(`            <tr class="${iteration === bestIter ? "best-row" : ""}">
                <td>${iteration}</td>
                <td><span class="score ${scoreClass(trainCorrect, trainRuns)}">${trainCorrect}/${trainRuns}</span></td>
                <td><span class="score ${scoreClass(testCorrect, testRuns)}">${testCorrect}/${testRuns}</span></td>
                <td class="description">${escapeHtml(h.description ?? "")}</td>
`);
    const cell = (r, extra) => {
      const pass = r?.pass ?? false;
      return `                <td class="result ${extra}${pass ? "pass" : "fail"}">${pass ? "✓" : "✗"}<span class="rate">${r?.triggers ?? 0}/${r?.runs ?? 0}</span></td>\n`;
    };
    for (const q of trainQueries) parts.push(cell(trainBy.get(q.query), ""));
    for (const q of testQueries) parts.push(cell(testBy.get(q.query), "test-result "));
    parts.push("            </tr>\n");
  }
  parts.push(`        </tbody>
    </table>
    </div>
`);
  parts.push(`
</body>
</html>
`);
  return parts.join("");
}

function main() {
  let opt;
  try {
    opt = parseArgs({
      allowPositionals: true,
      options: { output: { type: "string", short: "o" }, "skill-name": { type: "string", default: "" }, help: { type: "boolean", short: "h" } },
    });
  } catch (error) {
    console.error(`generate-report: ${error.message}\n${USAGE}`);
    process.exit(2);
  }
  if (opt.values.help) {
    console.log(USAGE);
    return;
  }
  const [input, ...extra] = opt.positionals;
  if (!input || extra.length) {
    console.error(USAGE);
    process.exit(2);
  }
  let data;
  try {
    data = JSON.parse(readFileSync(input === "-" ? 0 : input, "utf8"));
  } catch (error) {
    console.error(`generate-report: cannot read ${input === "-" ? "stdin" : input}: ${error.message}`);
    process.exit(1);
  }
  const html = generateHtml(data, { skillName: opt.values["skill-name"] });
  if (opt.values.output) {
    writeFileSync(opt.values.output, html);
    console.error(`report written to ${opt.values.output}`);
  } else {
    process.stdout.write(html + "\n");
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
