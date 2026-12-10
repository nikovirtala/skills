<!-- Changed from Anthropic's skill-creator (anthropics/skills b9e19e6f, Apache License 2.0): built from SKILL.md's "Description Optimization", with the trigger harness rebuilt on claude plugin eval, a positive control, 2-of-3 scoring and routing below the plateau. -->

# Routing a skill

Read this to measure whether a model-invoked skill fires, to read a failed control, or to offer routing or a rewrite. A skill the user invokes has no trigger eval: route it through a command or a pointer outside the skill. Trigger evals need Claude Code's CLI; anywhere else, triggering stays unmeasured.

## How a skill gets triggered

The model sees each skill's name and description in its listing and loads a skill when the description matches the request. Simple one-step requests often don't trigger a skill even when the description fits, because the model can answer them unaided; queries that only a skill makes easy are the ones that test triggering.

## Queries

Write `evals/triggers.json` (format in `cases.md`): at least 8 should-trigger queries in the user's words, indirect ones included, and 8 near-miss queries that share words with the skill but belong to a neighbour or need no skill. Make them realistic, with paths, names and the casual phrasing people type:

- Weak: `"Format this data"`. Strong: `"ok so my boss sent me Q4 sales final FINAL v2.xlsx and wants a profit margin column added next to revenue"`.
- Near misses are the valuable negatives: `"write a commit message for this diff"` for a release-notes skill, not `"write a fibonacci function"`.

Show the queries to the user before any run; `assets/eval_review.html` is a page for editing them (replace `__EVAL_DATA_PLACEHOLDER__`, `__SKILL_NAME_PLACEHOLDER__` and `__SKILL_DESCRIPTION_PLACEHOLDER__`, open it, and read the exported `eval_set.json`). Nothing is tuned on these queries, so all are scored.

## Running

```bash
node <writing-skills>/scripts/trigger-eval.mjs <skill> --model <the session's model> --max-cost-usd 10 --append
```

`--model` and `--max-cost-usd` are required: without them it exits with a usage error before it builds anything or calls `claude`, and no trigger entry is written without its model. It builds a temporary skills-directory plugin with the real skill installed as a skill, never as a command, beside its neighbours (`scope.json`'s list, else the skill's sibling folders), and runs each query as a `claude plugin eval` case 3 times, capped at 6 turns or 120 seconds. A run counts as triggered if the skill is invoked at any point before it ends, after a Bash or a Read included. A query triggers when 2 of its 3 runs do. Precision and recall are per query; the first-action rate, the share of positive runs whose first tool call is the skill, is per run.

Results, reports and kept traces (which give each run's tokens) go to the next `<skill>-workspace/iteration-N/`, one folder per `claude plugin eval` call. Runs don't stop at the first Skill call: the cap stands in for that. A 63-run eval costs about $6 at list price on a Sonnet-class model. `--dry-run` builds the plugin and counts the runs without running anything.

## The positive control

"Use the `<name>` skill to …" runs three times first. Fewer than 3 triggers stop the eval with no scores:

- **0 of 3**: "harness cannot detect this skill". The install, the plugin or the name is wrong; a 0% recall from such a harness means nothing.
- **1 or 2 of 3**: "harness detects this skill, but explicit invocation is flaky". Look at the cap, the model or the control prompt before any query.

## The plateau and routing

If recall on record is below 0.6, recommend routing and let the user pick; change nothing until they do:

- a pointer in AGENTS.md, CLAUDE.md or Kiro steering, outside the skill ("For release notes, use the release-notes skill");
- a session-start hook, for a discipline skill (in one study it took firing from 15% to 62%);
- user invocation through a client command that calls the skill, kept outside it;
- model invocation as it stands, at the recall measured;
- a rewrite of the description, below.

Rewording buys about 5 points of firing; a hook about 47. Most model-invoked skills get a routing recommendation, which is where the gain is.

## Rewrites, only on request

Only when the user asks, and at most twice per trigger eval: `--rewrite`. It splits the queries 60/40 into training and validation, asks `improve-description.mjs` (which calls `claude -p`) for a new description from the training misses, scores each candidate on all the queries, and keeps the higher validation accuracy, the earlier on a tie. If a rewrite wins, its result on record comes from at least 6 positive and 4 near-miss `fresh` queries no run has used. It never edits SKILL.md: it prints the change as a diff for the user to accept. The ledger entry records the chosen description's hash and the content hash the skill will have once the diff is applied, so the result on record matches the skill only if the user accepts the change. `scripts/generate-report.mjs` turns a rewrite history into an HTML table of each description against each query.

## Done

A trigger entry is in the ledger and the user has picked a routing option, or recall is at or above 0.6.
