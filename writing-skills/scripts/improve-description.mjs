#!/usr/bin/env node
// Proposes a new description for a skill from a trigger eval's misses, by
// asking `claude -p`. Only for a rewrite the user asked for (design
// requirement SC-41): trigger-eval.mjs calls it at most twice per eval and
// keeps the description with the higher validation accuracy. Ported from
// skill-creator's scripts/improve_description.py (Apache 2.0, changed:
// rewritten in Node; the writing tips follow writing-skills' description rule,
// a trigger condition first in the user's words with near-miss exclusions and
// never the workflow; the model call can be replaced for tests).
//
//   node improve-description.mjs --eval-results <results.json> --skill-path <dir>
//     [--history <history.json>] [--model <model>] [--verbose]
//
// Prints { description, history } as JSON. Exits 1 when claude -p fails or
// the skill can't be read, 2 on a usage error. Never prompts. Needs Node 22 or
// newer and nothing else. The functions are exported for
// improve-description.test.mjs (node --test).

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { readSkill } from "./skill.mjs";

export const USAGE = `usage: improve-description.mjs --eval-results <file> --skill-path <dir> [options]

Asks claude -p for a better description from a trigger eval's results
(results[] with query, should_trigger, triggers, runs and pass; summary with
passed, failed and total; description). Prints { description, history } as JSON.

  --history <file>   earlier attempts, so the model tries something different
  --model <model>    the model claude -p uses (default: claude's own)
  --verbose          print the scores and the result to stderr
  --help             show this help`;

export const MAX_DESCRIPTION = 1024;

/** Runs `claude -p` with the prompt on stdin; returns its text or throws with its stderr. */
export function callClaude(prompt, model, timeoutMs = 300_000) {
  const args = ["-p", "--output-format", "text"];
  if (model) args.push("--model", model);
  // CLAUDECODE is dropped so claude -p can run inside a Claude Code session, as upstream does.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== "CLAUDECODE"));
  const r = spawnSync("claude", args, { input: prompt, encoding: "utf8", env, timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024 });
  if (r.error) throw new Error(`could not run claude -p: ${r.error.message}`, { cause: r.error });
  if (r.status !== 0) throw new Error(`claude -p exited ${r.status}\nstderr: ${r.stderr}`);
  return r.stdout;
}

/** The prompt that asks for a new description. */
export function buildPrompt({ skillName, skillContent, currentDescription, evalResults, history = [], testResults = null }) {
  const results = evalResults.results ?? [];
  const failed = results.filter((r) => r.should_trigger && !r.pass);
  const falseTriggers = results.filter((r) => !r.should_trigger && !r.pass);
  const train = `${evalResults.summary.passed}/${evalResults.summary.total}`;
  const scores = testResults ? `Train: ${train}, Test: ${testResults.summary.passed}/${testResults.summary.total}` : `Train: ${train}`;
  let p = `You are optimizing a skill description for a Claude Code skill called "${skillName}". A "skill" is sort of like a prompt, but with progressive disclosure -- there's a title and description that Claude sees when deciding whether to use the skill, and then if it does use the skill, it reads the .md file which has lots more details and potentially links to other resources in the skill folder like helper files and scripts and additional documentation or examples.

The description appears in Claude's "available_skills" list. When a user sends a query, Claude decides whether to invoke the skill based solely on the title and on this description. Your goal is to write a description that triggers for relevant queries, and doesn't trigger for irrelevant ones.

Here's the current description:
<current_description>
"${currentDescription}"
</current_description>

Current scores (${scores}):
<scores_summary>
`;
  if (failed.length) {
    p += "FAILED TO TRIGGER (should have triggered but didn't):\n";
    for (const r of failed) p += `  - "${r.query}" (triggered ${r.triggers}/${r.runs} times)\n`;
    p += "\n";
  }
  if (falseTriggers.length) {
    p += "FALSE TRIGGERS (triggered but shouldn't have):\n";
    for (const r of falseTriggers) p += `  - "${r.query}" (triggered ${r.triggers}/${r.runs} times)\n`;
    p += "\n";
  }
  if (history.length) {
    p += "PREVIOUS ATTEMPTS (do NOT repeat these — try something structurally different):\n\n";
    for (const h of history) {
      const trainS = `${h.train_passed ?? h.passed ?? 0}/${h.train_total ?? h.total ?? 0}`;
      const testS = h.test_passed != null ? `${h.test_passed}/${h.test_total ?? "?"}` : null;
      p += `<attempt train=${trainS}${testS ? `, test=${testS}` : ""}>\n`;
      p += `Description: "${h.description}"\n`;
      if (h.results) {
        p += "Train results:\n";
        for (const r of h.results) p += `  [${r.pass ? "PASS" : "FAIL"}] "${String(r.query).slice(0, 80)}" (triggered ${r.triggers}/${r.runs})\n`;
      }
      if (h.note) p += `Note: ${h.note}\n`;
      p += "</attempt>\n\n";
    }
  }
  p += `</scores_summary>

Skill content (for context on what the skill does):
<skill_content>
${skillContent}
</skill_content>

Based on the failures, write a new and improved description that is more likely to trigger correctly. Generalize from the failures to broader categories of user intent rather than listing the queries you see: the description is injected into every query beside many other skills, and a list of cases overfits.

Keep it under about 100 words; there is a hard limit of ${MAX_DESCRIPTION} characters.

Write it to these rules:
- Open with the condition for using the skill, in the user's words: "Use when ...". The key use comes first.
- Add near-miss exclusions where the failures show false triggers: "Not for ...".
- Never describe the skill's steps or workflow: an agent that reads the workflow in the description follows it instead of reading the skill.
- Make it distinctive among the other skills in the listing.
- If earlier attempts failed, change the sentence structure, not only the words.

Please respond with only the new description text in <new_description> tags, nothing else.`;
  return p;
}

const parse = (text) => {
  const m = text.match(/<new_description>([\s\S]*?)<\/new_description>/);
  return (m ? m[1] : text).trim().replace(/^"+|"+$/g, "");
};

/**
 * A new description, asking `call(prompt, model)` (default: claude -p) once,
 * and once more with a shortening request if the answer is over 1,024
 * characters. Returns { description, transcript }.
 */
export function improveDescription(opts, call = callClaude) {
  const prompt = buildPrompt(opts);
  const text = call(prompt, opts.model);
  let description = parse(text);
  const transcript = { iteration: opts.iteration ?? null, prompt, response: text, parsed_description: description, char_count: description.length, over_limit: description.length > MAX_DESCRIPTION };
  if (description.length > MAX_DESCRIPTION) {
    const shorten = `${prompt}\n\n---\n\nA previous attempt produced this description, which at ${description.length} characters is over the ${MAX_DESCRIPTION}-character hard limit:\n\n"${description}"\n\nRewrite it to be under ${MAX_DESCRIPTION} characters while keeping the most important trigger words and intent coverage. Respond with only the new description in <new_description> tags.`;
    const shortText = call(shorten, opts.model);
    description = parse(shortText);
    Object.assign(transcript, { rewrite_prompt: shorten, rewrite_response: shortText, rewrite_description: description, rewrite_char_count: description.length });
  }
  transcript.final_description = description;
  if (opts.logDir) {
    mkdirSync(opts.logDir, { recursive: true });
    writeFileSync(join(opts.logDir, `improve_iter_${opts.iteration ?? "unknown"}.json`), JSON.stringify(transcript, null, 2));
  }
  return { description, transcript };
}

function main() {
  let opt;
  try {
    opt = parseArgs({
      options: {
        "eval-results": { type: "string" },
        "skill-path": { type: "string" },
        history: { type: "string" },
        model: { type: "string" },
        verbose: { type: "boolean" },
        help: { type: "boolean", short: "h" },
      },
    });
  } catch (error) {
    console.error(`improve-description: ${error.message}\n${USAGE}`);
    process.exit(2);
  }
  if (opt.values.help) {
    console.log(USAGE);
    return;
  }
  const { "eval-results": resultsPath, "skill-path": skillPath } = opt.values;
  if (!resultsPath || !skillPath) {
    console.error(USAGE);
    process.exit(2);
  }
  const skill = existsSync(join(skillPath, "SKILL.md")) ? readSkill(skillPath) : null;
  if (!skill || skill.error) {
    console.error(`improve-description: cannot read ${join(skillPath, "SKILL.md")}${skill?.error ? `: ${skill.error}` : ""}`);
    process.exit(1);
  }
  const evalResults = JSON.parse(readFileSync(resultsPath, "utf8"));
  const history = opt.values.history ? JSON.parse(readFileSync(opt.values.history, "utf8")) : [];
  if (opt.values.verbose) console.error(`current: ${evalResults.description}\nscore: ${evalResults.summary.passed}/${evalResults.summary.total}`);
  let description;
  try {
    ({ description } = improveDescription({
      skillName: skill.fields.name,
      skillContent: skill.text,
      currentDescription: evalResults.description,
      evalResults,
      history,
      model: opt.values.model,
    }));
  } catch (error) {
    console.error(`improve-description: ${error.message}`);
    process.exit(1);
  }
  if (opt.values.verbose) console.error(`improved: ${description}`);
  const entry = { description: evalResults.description, ...evalResults.summary, results: evalResults.results };
  console.log(JSON.stringify({ description, history: [...history, entry] }, null, 2));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
