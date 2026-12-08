# Design document: writing-skills, an evidence-first skill-creator

Dec 8, 2026 · drafted by Claude for @Niko Virtala · revised after a fresh-agent review, posted on the pull request. Below, "skill-creator" means Anthropic's.

skill-creator is the skill agents use to write, test and improve skills. This design rebuilds it as writing-skills around one rule: a skill is done when it has beaten the same agent without it, on its target models, with the evidence kept beside it. Today's version drafts before testing, calls 4–6 runs a benchmark and can report 0% triggering without warning.

## Context and scope

**What exists.** The newest revision available here (synced to this workspace, ahead of GitHub) is about 5,900 lines: a SKILL.md body of 513 lines (38,100 characters, about 9,500 tokens), three subagent prompts, a 514-line `references/schemas.md`, a browser viewer and nine Python scripts. It drafts the skill, runs 2–3 test prompts once with and without it, grades, shows the viewer and revises, then can tune the description with a 20-query trigger loop.

**What the research found** (the report "What makes agent skills excellent", 8 Dec 2026):

- **Excellent skills are small, tested deltas,** proven against a no-skill baseline. Curated skills added 16.6 points on SkillsBench, yet in its first version hurt 16 of 84 tasks.
- **Triggering fails more often than content.** Vercel's skill was never invoked in 56% of cases. "Pushy" wording added 5.2 points to indirect firing; a session-start hook took it from 15% to 62%.
- **skill-creator's evaluation design is sound, its practice is not.** It drafts before testing, tests one model, runs 2–3 cases once, pools "variance" across cases and has no gotchas. Its trigger harness writes the skill into `.claude/commands/` and stops at the first other tool call; four user reports say it scores 0% recall whatever the description ([#87915](https://github.com/anthropics/claude-code/issues/87915), [#32184](https://github.com/anthropics/claude-code/issues/32184), [#60826](https://github.com/anthropics/claude-code/issues/60826), [#62831](https://github.com/anthropics/claude-code/issues/62831); status unconfirmed).
- **Human-gated eval loops are standard practice.** Autonomous rewriting gained 0.1 points under the one independent audit, at 16% more tokens.

**What we are building.** A fork of the synced revision, changed in place. It keeps the viewer page, the subagent prompts, the case-folder format and the `evals.json` handling; rewrites SKILL.md; ports the scripts to Node (Q-2), turning `quick_validate.py` into the checker `check-skill.mjs`, giving `aggregate-benchmark.mjs` the verdict and the ledger, and replacing `run_eval.py` and `run_loop.py` with `trigger-eval.mjs`; and adds the `evals/` files every built skill gets. `claude plugin eval`, `/skill-doctor` and Anthropic's upstream copy are out of scope.

**This repository.** Every skill sits at the root and installs on its own (decision `rzqy046d`), is in the `nikovirtala-skills` plugin (`68tc737r`) and may join job plugins (`cndemsk5`), and is listed in the README's tables (`phhf09wb`). Its scripts are Node `.mjs` with `.test.mjs` beside them, and CI runs only `node --test` and markdownlint on every Markdown file.

**Sources.** [skill-creator](https://github.com/anthropics/skills/tree/main/skills/skill-creator) and the synced revision; the [Agent Skills specification](https://agentskills.io/specification) and its guides on [best practices](https://agentskills.io/skill-creation/best-practices), [evaluating](https://agentskills.io/skill-creation/evaluating-skills) and [descriptions](https://agentskills.io/skill-creation/optimizing-descriptions); Anthropic's [best practices](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices), [Claude Code skills docs](https://code.claude.com/docs/en/skills) and [Lessons from building Claude Code](https://claude.com/blog/lessons-from-building-claude-code-how-we-use-skills); [superpowers writing-skills](https://github.com/obra/superpowers/blob/main/skills/writing-skills/SKILL.md); [Pocock's writing-for-agents](https://github.com/mattpocock/skills/blob/main/skills/productivity/writing-for-agents/SKILL.md); AWS's [DevOps Agent](https://aws.amazon.com/blogs/mt/best-practices-for-writing-aws-devops-agent-skills/) and [Strands Evals](https://aws.amazon.com/blogs/machine-learning/evaluate-skill-equipped-agents-with-strands-evals-and-amazon-bedrock-agentcore/) posts; [SkillsBench](https://arxiv.org/abs/2602.12670v2), [BiPA](https://arxiv.org/pdf/2610.37201), [Vercel](https://vercel.com/blog/agents-md-outperforms-skills-in-our-agent-evals) and [the hook study](https://towardsdatascience.com/a-session-start-hook-raised-claude-code-skill-firing-from-15-to-62/).

## Why a design doc

The bugs are easy; three contested trade-offs are not. **Rigour against cost:** how much evidence (cases, repeats, models, fresh queries) is enough to call a result uplift? **Concision against coverage:** skill-creator orchestrates subagents, formats and four environments, yet its 9,500-token body contradicts its teaching. **Automation:** the evidence favours human-gated loops, leaving which edits a person approves and when reruns happen. The guidance also disagrees on description voice, tone and length, and the skill must take a side.

## Goals and non-goals

### Goals

- A skill is done only once it has beaten its baseline (no skill, or its previous version) on its target models, with the evidence beside it.
- The gap is found before writing: the content answers the failures the baseline shows.
- Triggering is measured with the real skill among its neighbours; a harness that cannot see a trigger says so instead of reporting 0%; when rewording stops helping, writing-skills recommends routing.
- A change to the skill, its cases or its targets brings a rerun offer, and regressions and dead weight come back as proposals a person approves.
- writing-skills meets its own standards: a body under 5,000 tokens, gotchas, a clean run of its checker.
- Built skills keep to the open specification, with client-specific fields only for targeted clients.

### Non-goals

- Autonomous self-improvement, as GEPA and SkillOpt offer: no edit lands unseen.
- Publication-grade statistics; the verdict is an integer sign rule for small samples.
- Turning production signals (review comments, logs) into cases automatically.
- A second runner where the platform has one: runs go through `claude plugin eval` wherever it can (Q-3), and writing-skills keeps only the bookkeeping.
- Redesigning the review viewer, or auditing third-party skills.

## Overview

writing-skills is a fork of skill-creator's synced revision. Its SKILL.md is rewritten as a short router over six stages: **Scope, Find the gap, Write the delta, Prove it, Route it and Keep it.** Each stage has a done condition and a reference file, read only at that stage.

The verdict step, in `aggregate-benchmark.mjs`, turns graded runs into per-case verdicts from integer pass counts (uplift shown, no uplift, regression, inconclusive) and appends them to `evals/ledger.jsonl`. The ledger and `evals/scope.json` (type and targets) close the loop: reruns are compared with them, and findings come back as diffs a person accepts.

The main changes: baseline runs before writing; a proof of 5 cases × 3 runs after the assertions are frozen, anything less being smoke; trigger evals with the real skill, a positive control and fresh queries, giving way to routing below a recall plateau; and a body under 5,000 tokens.

**The weakest part** is whether the assertions and the LLM grader measure what matters: the same agent writes the cases and an LLM grades them, so a verdict can be stably wrong. It is proved wrong if a person grading 30 runs blind agrees with the grader on fewer than 27 (Q-9). The second risk is whether 5 cases × 3 runs give the same verdict twice (Q-4).

## Detailed design

```mermaid
flowchart LR
  S[Scope] --> G[Find the gap: baseline runs first]
  G -->|baseline passes every case| X[Stop: no skill needed, or harder cases]
  G --> W[Write the delta]
  W --> P[Prove it: per-case verdict]
  P -->|regression or inconclusive| W
  P -->|uplift shown| R[Route it: model-invoked skills]
  R --> K[Keep it: ledger and reruns]
  K -->|skill, cases or targets changed| P
```

### Scope

The skill's type sets the defaults for invocation and for how the skill is proved:

| Type | Holds | Invoked by | Proved by |
| --- | --- | --- | --- |
| Capability | How to produce an output the model gets wrong | the model | Output assertions; shrinks as models improve |
| Preference | A team's conventions and formats | the model | Fidelity assertions |
| Discipline | A rule agents skip under pressure (test first, verify before done) | the model, often with a hook | Pressure scenarios, as in superpowers |
| Orchestration | A multi-step process the user starts | the user | Cases that invoke it by name; no trigger eval |

It checks a skill is the right container: always-needed knowledge goes in AGENTS.md (Vercel: 100% against the skill's 53%), must-hold rules in hooks, deterministic steps in scripts, fast-changing facts in memory (AWS). If not, it says so and stops. Type, invocation, target models and target clients go to `evals/scope.json` (Q-5). **Trade-off:** one more question up front, for the right defaults from the first run.

### Find the gap

writing-skills writes at least 5 realistic cases in the user's words, one an edge case, each with an expected outcome and at least one *guard* assertion written from it before any run, so a regression has something to fail. It runs each once without the skill, reads transcripts as well as outputs, and writes a gap list: each failure, its case, and where it went wrong. Each failure becomes a *failure* assertion and a source of gotchas. If the baseline passes every case, the skill is not needed or the cases are too easy (Tessl saw both configurations score 100%); writing-skills says which, and stops or makes the cases harder.

These runs feed the gap list only: the proof never reuses the runs its assertions were picked from (SC-21). Without subagents the agent runs the cases itself, unmeasured (SC-35). **Trade-off:** five runs before the first draft, so content rests on observed failures and empty skills are caught unwritten.

### Write the delta

`references/writing.md` teaches, with sources:

- **Inclusion test.** Every line answers a failure on the gap list or a decision the agent faces, or it is cut. In agentskills.io's words: "Would the agent get this wrong without this instruction?"
- **Description.** Trigger condition first, in the user's words ("Use when …"), with near-miss exclusions ("Not for …") and the key use early, as Claude Code truncates at 1,536 characters. Never the workflow: superpowers saw an agent do one review instead of two because the description summarised a two-review process. Quoted YAML, under 1,024 characters. This sides with the open specification and Anthropic's 2026 skills against the platform docs' "third person" rule.
- **Body.** Decision points first; gotchas as wrong/right pairs; every workflow ends at a completion gate that needs checkable evidence; each reference named with the condition for reading it; fragile or repeated steps as scripts with `--help` and structured output; prohibitions only for rules agents skip under pressure, positive recipes for output shape (superpowers' "Match the Form to the Failure"); rules that must survive compaction in the first 5,000 tokens.
- **No line-count target.** Sources disagree (20, 200–400 and under 500 lines); the checker warns past 500 lines or 5,000 tokens, and the proof cuts sections that move no case.

For the checker, the *body* is everything after the frontmatter, a *reference* any other `.md` file SKILL.md names, a *script* a file in `scripts/` run as a command (a Python `__main__` entry or a Node entry point, not a test), and *time-sensitive wording* "currently", "recently", "nowadays", "today's", "these days" or "as of" plus a year.

### Prove it

| Tier | Cases | Runs per configuration | Models | What it may be called |
| --- | --- | --- | --- | --- |
| smoke | 1 or more | 1 | the session's model | "smoke", never uplift |
| proof | 5 or more | 3 | the session's model | its verdict |
| release | 5 or more | 3 | each target model | its verdict for each model |

A proof is 30 runs, where today's default is 4–6. A release on two models is 60.

**Running and grading.** `claude plugin eval` runs the case folders with the skill installed, locally or in CI, if it reports per run and per grader (Q-3); otherwise subagents run them, as today. The grader stays: evidence for every pass, critique of weak assertions; scripts check what they can.

**The verdict rule.** For a case with *a* assertions and *r* runs per configuration:

- *W* is the number of passes with the skill, summed over the runs, and *B* the same for the baseline.
- The threshold is *T* = max(2, ⌈0.2 × *a* × *r*⌉).
- A case is a **win** if *W* − *B* ≥ *T*, a **loss** if *B* − *W* ≥ *T*, and otherwise a **tie**.
- The verdict is **regression** if any case is a loss; **uplift shown** if at least half the cases (rounded up) are wins and none is a loss; **no uplift** if every case ties; **inconclusive** otherwise.

With *T* at least 2 and at least 20% of the assertion-runs, no single flipped assertion decides a case, and integers leave no floating-point boundary. The step also flags **saturated** cases (both configurations at 95% or more), **slipped** cases (a tie with *W* < *B*), **non-discriminating** assertions (passing in every run of both) and **noisy** cases (one configuration's runs differing by more than half of *a*), and reports tokens and seconds per run.

**Iterating.** Edits come from failing cases and their transcripts; repeated work becomes a script. When pass rates stall for two iterations, writing-skills proposes an edit that only deletes ("try removing instructions", agentskills.io). Every run of a proof, baseline included, is made after the assertions are frozen and after the last edit, because BiPA shows how selecting on the same runs inflates gains. The viewer stays the human gate on output quality; the blind comparator stays optional.

### Route it

Only for model-invoked skills; like today's harness, it needs Claude Code's CLI.

- **Queries.** At least 8 should-trigger queries in the user's words, indirect ones included, and 8 near-miss should-not queries, split 60/40 into training and validation; at least 6 positive and 4 negative fresh queries are held back to the end.
- **Runs.** `trigger-eval.mjs` builds a temporary project with the real skill at `.claude/skills/<name>/` beside the user's neighbouring skills. Runs go through the CLI's `tool_used: Skill` grader where Q-3 shows it can, otherwise through `claude -p`; the script keeps the bookkeeping either way (split, control, fresh set, plateau). A run ends at the skill's first invocation (triggered) or at a cap of 6 tool calls or 120 seconds (a miss, Q-6). A query is triggered when 2 of its 3 runs trigger. Precision and recall are per query; the first-action rate is per run.
- **Positive control.** "Use the `<name>` skill to …" runs three times first; fewer than 3 triggers stops the eval with "harness cannot detect this skill", turning a silent 0% into an error.
- **Revisions.** At most two, keeping the higher validation accuracy (correct out of 8), the earlier on a tie. Fresh-set precision and recall go on record.
- **Plateau.** If fresh-set recall after the last revision is below 0.6 (Q-6), writing-skills stops rewording and recommends routing for the user to pick: a pointer in AGENTS.md, CLAUDE.md or Kiro steering, outside the skill; a session-start hook for discipline skills; or user invocation, a frontmatter field in Claude Code, offered only where Claude Code is a target (Q-8).

**Trade-off:** two revisions leave some recall unclaimed, but wording buys about 5 points and a hook about 47. Misses run to the cap, so token cost is measured in the Q-3 spike.

### Keep it

`evals/scope.json` (type and targets) and `evals/ledger.jsonl` (one entry per proof or trigger eval) are committed with the skill; packaging leaves `evals/` out. A ledger entry, sketched:

```json
{"schema": "skill-ledger/v1", "kind": "proof", "date": "2026-12-08", "model": "claude-sonnet-5-5",
 "targets": ["claude-sonnet-5-5", "claude-haiku-5-5"], "content_hash": "sha256:…", "cases_hash": "sha256:…",
 "verdict": "uplift shown", "cases": {"groups-by-component": [6, 3, "win"]}, "tokens": {"with": 41200, "baseline": 30100}}
```

The content hash covers every file outside `evals/`, the cases hash the case folders. The checker warns, and writing-skills offers a rerun, when either hash differs from the latest verdict's or a target model has no verdict on the current hashes; run on such a model, writing-skills says so (SC-45). It never schedules a rerun, but gives one command any CI can run (`node scripts/aggregate-benchmark.mjs --rerun`, or `claude plugin eval`). A regression marks the skill regressed in the ledger and brings a fix-or-revert diff; releasing anyway is the user's call (Q-7). No uplift brings a proposal to cut sections whose gotchas came from now-saturated cases, or to retire the skill if no target is left where it showed uplift. A stable result is a ledger entry only. Every change is a diff covering one concern.

### The shape of writing-skills

```text
writing-skills/
├── SKILL.md         stages, done conditions, rules for every stage, gotchas
├── references/      scoping, writing, cases, proving, routing, keeping, environments (.md)
├── agents/          grader, comparator, analyzer (each gains a table of contents)
├── scripts/         check-skill.mjs, aggregate-benchmark.mjs (verdict, ledger), trigger-eval.mjs,
│                    improve-description.mjs, package-skill.mjs (each with --help and a .test.mjs)
├── eval-viewer/     viewer.html unchanged, generate-review.mjs ported
└── evals/           its own scope, cases and ledger
```

Run mechanics (spawning, timing, grading formats, viewer commands, description steps) move to `proving.md` and `routing.md`, the claude.ai, Cowork and saving branches to `environments.md`, formats to `cases.md`, and the padding goes. **Proving SC-1 cheaply:** a skeleton body with all six stages and done conditions, the rules, eight gotchas (from timing capture to never installing a skill as a command) and the reference table is 5,300 characters, about 1,300 tokens (attached to the pull request).

**Proposed description:** "Use when the user wants to create a skill, turn a workflow into one, improve or fix a skill, test whether a skill helps, or find out why a skill doesn't trigger. Not for running a skill, or for writing CLAUDE.md or AGENTS.md." Its own cases include "turn this conversation into a skill" and "my skill never triggers", and the new version must show uplift against the current one before replacing it.

**What the fork costs.** SKILL.md is rewritten, so upstream changes are read and ported by hand: five public commits from October 2025 to March 2026 plus the synced revision, about five changes a year.

## Requirements

"The checker" is `scripts/check-skill.mjs`, "the verdict step" `scripts/aggregate-benchmark.mjs`.

- **SC-1** The SKILL.md body MUST stay under 5,000 tokens, counted as characters ÷ 4.
- **SC-2** writing-skills MUST pass its own checker with no errors.
- **SC-3** Every reference over 100 lines MUST open with a table of contents.
- **SC-4** SKILL.md MUST name each reference with the condition for reading it.
- **SC-5** The checker MUST report as errors: unparseable frontmatter, a name breaking the specification or differing from its folder, a description over 1,024 characters, a reference over one level deep.
- **SC-6** The checker SHOULD warn about: a body over 500 lines or 5,000 tokens, no gotchas in a body over 100 lines, a description not opening with a trigger condition, time-sensitive wording, a long reference without contents, a script without `--help`, a client-specific frontmatter field.
- **SC-7** The checker MUST offer `--json` output as a `skill-check/v1` document.
- **SC-8** The checker MUST warn when a target model has no verdict on the current content and cases hashes.
- **SC-9** For a new skill, writing-skills MUST run the cases without the skill before writing the body.
- **SC-10** When the baseline passes every case, writing-skills MUST say so before writing a skill.
- **SC-11** The proof report SHOULD name, for each gotcha, the case whose baseline showed the failure.
- **SC-12** Descriptions writing-skills writes MUST open with the condition for using the skill.
- **SC-13** Descriptions writing-skills writes MUST NOT list the skill's steps.
- **SC-14** writing-skills SHOULD classify each skill by type and state the defaults it takes from it.
- **SC-15** For an orchestration skill, writing-skills SHOULD propose user invocation where target clients support it.
- **SC-16** For a rule that must always hold, writing-skills SHOULD propose a hook or a script over prose.
- **SC-17** A proof MUST run at least 5 cases with at least 3 runs per configuration.
- **SC-18** A proof MUST compare against no skill for a new skill, the previous version for a changed one.
- **SC-19** The verdict step MUST decide each case from integer pass counts by the rule in "Prove it", never from pooled runs.
- **SC-20** Results below the proof tier MUST be labelled smoke, never uplift.
- **SC-21** Every run in a proof, baseline included, MUST follow the freezing of the assertions and the last edit.
- **SC-22** The verdict step MUST flag saturated cases, slipped cases and non-discriminating assertions.
- **SC-23** After two iterations with stalled pass rates, writing-skills SHOULD propose a deletion-only edit.
- **SC-24** Trigger evals MUST install the skill as a skill, never as a command.
- **SC-25** A trigger run MUST count as triggered if the skill is invoked at any point before it ends.
- **SC-26** A trigger eval SHOULD report the per-run first-action rate separately.
- **SC-27** A trigger eval SHOULD install the user's neighbouring skills.
- **SC-28** A trigger eval MUST run the positive control three times first and report no scores unless all three trigger.
- **SC-29** The trigger result on record MUST come from at least 6 positive and 4 near-miss fresh queries unused in revision.
- **SC-30** When fresh-set recall after the last revision is below the plateau, writing-skills MUST stop rewording and recommend routing.
- **SC-31** Every proof and every trigger eval MUST append one entry to `evals/ledger.jsonl`.
- **SC-32** The ledger MUST NOT contain outputs, transcripts or input files.
- **SC-33** Changes found by a rerun MUST reach the user as a diff to accept.
- **SC-34** On a rerun showing no uplift, writing-skills SHOULD propose cutting sections tied to saturated cases, or retiring the skill.
- **SC-35** Without subagents, writing-skills MUST label every result unmeasured and name the stages it skipped.
- **SC-36** Built skills MUST validate against the Agent Skills specification, apart from fields for client targets the user named.
- **SC-37** writing-skills MUST read existing `evals/evals.json` files as well as case folders.
- **SC-38** writing-skills MUST NOT rewrite an existing `evals/evals.json` unless asked.
- **SC-39** Each case MUST have an assertion written from its expected outcome before any run.
- **SC-40** A trigger query MUST count as triggered when 2 of its 3 runs trigger.
- **SC-41** writing-skills MUST revise a description at most twice per trigger eval.
- **SC-42** Between descriptions, the higher validation accuracy MUST win, the earlier on a tie.
- **SC-43** A trigger run SHOULD end at the skill's first invocation or at its cap.
- **SC-44** Each ledger entry MUST record the content hash, cases hash, model and targets.
- **SC-45** On a target model with no verdict for the current hashes, writing-skills SHOULD say so and offer a rerun.
- **SC-46** writing-skills' scripts MUST be Node `.mjs` files that use only Node's standard library.

## Worked examples

### A new preference skill earns "uplift shown", one case on the boundary

`release-notes` turns merged pull requests into the team's format. Proof tier on `claude-sonnet-5-5` against no skill; cells give assertions passed per run. No assertion outside `single-pr` passes in all six runs.

| Case (assertions) | With skill | Baseline | *W* − *B* | *T* | Result |
| --- | --- | --- | --- | --- | --- |
| groups-by-component (4) | 4, 4, 3 | 2, 2, 1 | +6 | 3 | win |
| drops-internal-ticket-ids (5) | 4, 5, 5 | 3, 3, 4 | +4 | 3 | win |
| breaking-change-first (4) | 3, 3, 4 | 2, 3, 2 | +3 | 3 | win, on the boundary |
| single-pr (4) | 4, 4, 4 | 4, 4, 4 | 0 | 3 | tie |
| empty-release (5) | 3, 3, 4 | 4, 4, 4 | −2 | 3 | tie |

`breaking-change-first` wins at exactly *T*; one pass fewer would tie. A 10-assertion case at 3 against 1 per run is a win at *W* − *B* = *T* = 6, where floating point would compute 0.19999… and call it a tie.

Expected result:

```text
release-notes · proof · claude-sonnet-5-5 · baseline: none
verdict: uplift shown (3 wins, 2 ties, 0 losses of 5 cases)
  single-pr       tie  saturated; 4 assertions pass in every run of both
  empty-release   tie  slipped: 10 passes with the skill, 12 without
cost: with the skill 41,200 tokens and 52 s per run; baseline 30,100 tokens and 38 s
```

Today's aggregation would pool this into 0.87 against 0.69, a +0.18 that hides the slip.

### A description plateaus and writing-skills recommends routing

The skill is installed beside 12 neighbours; `scope.json` targets Claude Code and claude.ai. 20 queries (10 positive, 10 near-miss) split 12/8 into training and validation; 10 fresh ones (6 positive) are held back.

1. **Control:** "Use the release-notes skill to write notes for v2.3" triggers 3 of 3.
2. **Indirect query:** "can you write up what shipped in 2.3? the merged PRs are on main" calls Bash (`git log`), Read (`CHANGELOG.md`), then the skill: triggered, not first action. Today's harness would have stopped at Bash and counted a miss.
3. **Validation:** no negative triggers; accuracy 5/8 for the original, 6/8 for revision 1 ("Use when the user asks for release notes, a changelog, what shipped or notes for a version tag. Not for commit messages or pull request descriptions."), 6/8 for revision 2, so the tie keeps revision 1.
4. **Fresh set:** 3 of 6 positives trigger in 2 or more of 3 runs; 3 of 18 positive runs have the skill first; no negative triggers.

Expected result:

```text
positive control: 3/3
validation accuracy: original 5/8, revision 1 6/8, revision 2 6/8; kept revision 1
fresh: precision 1.00, recall 0.50, first action 0.17 (3/18 runs)
recall below 0.6 after the last revision: recommending routing
```

writing-skills appends the result to the ledger and offers, changing nothing until the user picks: a line in AGENTS.md ("For release notes, use the release-notes skill"); user invocation as `/release-notes`, a field Claude Code reads and the checker warns about; or model invocation that catches about half of indirect requests.

### A new target model finds no uplift

`pdf-forms` has "uplift shown" on `model-a`. The user adds `model-b` to `scope.json`; run on `model-b`, writing-skills finds a target with no verdict and offers a release-tier rerun. Each case has 4 assertions, so *T* = 3.

| Case | With skill | Baseline | *W* − *B* |
| --- | --- | --- | --- |
| fills-checkbox-fields | 4, 4, 4 | 4, 4, 4 | 0 |
| flattens-before-signing | 4, 4, 4 | 4, 4, 4 | 0 |
| handles-encrypted-pdf | 3, 4, 3 | 3, 3, 3 | +1 |
| preserves-fonts | 3, 3, 2 | 3, 3, 3 | −1 |
| multi-page-tables | 4, 3, 4 | 3, 4, 3 | +1 |

Expected result:

```text
pdf-forms · release · model-b · baseline: none
verdict: no uplift (0 wins, 5 ties, 0 losses of 5 cases)
  fills-checkbox-fields     tie  saturated
  flattens-before-signing   tie  saturated
  preserves-fonts           tie  slipped: 8 passes with the skill, 9 without
cost: with the skill 41,300 tokens and 49 s per run; baseline 30,200 tokens and 40 s
previous on model-a: uplift shown (2026-11-02)
```

writing-skills proposes a diff cutting the two sections whose gotchas came from the saturated cases, and applies nothing; with uplift still shown on `model-a`, it does not propose retirement.

### check_skill on today's skill-creator

`node scripts/check-skill.mjs skill-creator/` on the synced revision is expected to print:

```text
warning  body         513 lines, about 9,500 tokens; keep under 500 lines and 5,000 tokens
warning  description  opens with what the skill does ("Create new skills…"), not when to use it
warning  time         "very recently" (line 34), "currently" (line 67), "Today's" (line 323)
warning  gotchas      no gotchas section in a 513-line body
warning  references   no contents in references/schemas.md (514 lines), agents/analyzer.md (276),
                      agents/grader.md (223), agents/comparator.md (202)
warning  scripts      no --help: scripts/package_skill.py, scripts/quick_validate.py
warning  ledger       no evals/ledger.jsonl: the current content has no verdict
0 errors, 7 warnings
```

Exit code 0: today's skill-creator is valid against the specification; every finding is about quality.

## Alternatives considered

**Do nothing: keep Anthropic's skill-creator.** Free, with Anthropic's updates. But its trigger harness can report 0% recall without warning, its defaults cannot separate uplift from noise, and it drafts before testing, uses one model and has no maintenance loop. Rejected: its main failure is silent false confidence.

**Patch upstream.** Send the harness fix and trimming to anthropics/skills; it helps everyone. But changes arrive there as bulk "export latest skills" commits with no visible public review, the four bug reports show no response we could see, and patches would not reorder the work or add the ledger. Rejected as the design; filing the harness bug upstream is a cheap follow-up either way.

**Rebuild from scratch (the first draft).** A clean start with no inherited text. But it throws away a working viewer, subagent prompts and a case format `claude plugin eval` already reads, and loses line-by-line comparison with upstream. Rejected for the fork, whose scripts are ported to Node (Q-2).

**Adopt superpowers' writing-skills.** It tests first and keeps descriptions to triggers, but has no runner, grader, viewer, trigger measurement or ledger, and suits discipline skills. We borrow its pressure scenarios and description rule instead.

**An automatic optimiser (GEPA or SkillOpt style).** Edits that score better on validation are kept with no person involved; such tools report 19–25 points. BiPA measured +0.1 on held-out tests, found the reported gains reproducible by chance with probability 0.56–0.94, and saw 16% more tokens; self-written instructions also widen injection exposure. Rejected, and a non-goal.

**Four skills: write, prove, route, keep.** They would compete in the listing and duplicate the formats; one skill with a reference per stage saves the same context. Rejected.

## Cross-cutting concerns

**Security.** Runs execute the skill's scripts in a temporary project, with only the tools the case's `prompt.md` allows; neighbouring skills are copied from the user's installed set, never downloaded. The checker warns about scripts that fetch and run remote code or read credential paths (script-bundling skills were 2.12 times as likely to be vulnerable in a 31,132-skill audit). Grader, analyzer and the agent proposing edits treat outputs and transcripts as data, never instructions: skill files reached up to 80% injection success in Skill-Inject. No edit lands unseen (SC-33).

**Licence.** skill-creator is Apache 2.0: the fork keeps its `LICENSE.txt`, and each changed file says it was changed.

**Privacy.** Case `files/` are committed, so writing-skills asks before copying in personal data. Outputs and transcripts stay in `<skill>-workspace/`, never packaged. The ledger holds numbers, ids and hashes only (SC-32).

**Observability.** The ledger records verdicts and `benchmark.json` iterations. For real-world triggering, writing-skills recommends, but does not install, a hook logging skill invocations, as Anthropic uses.

**Agent use.** What must survive compaction comes first in the body; scripts have `--help`, never prompt, and print versioned JSON.

**Cost.** A proof is 30 runs plus 5 gap runs, against today's 4–6; at 30,000–90,000 tokens a run (the schema's example shows 84,852), about 1–3 million tokens per proof iteration plus grading. Drafting uses smoke runs; a proof runs only when the user wants a verdict. Trigger evals make at most 213 runs against today's 300, but misses run to the cap, so the token comparison waits for Q-3.

## Open questions

All eight are for nikovirtala to decide.

- **Q-3** Can `claude plugin eval` report per run and per grader, install neighbouring skills, give its `tool_used: Skill` grader a positive control, detection anywhere and an early stop, and accept `scope.json` and `ledger.jsonl` in `evals/`? Recommendation: a one-skill spike that also measures tokens per trigger run; delegate whatever it can do.
- **Q-4** Is the verdict stable? Recommendation: on 4 skills, run each configuration 15 times per case (600 runs, about 18–54 million tokens) and split them into 20 independent proofs; fail if 3 or more disagree with their skill's majority verdict (about 80% chance of catching a true 20% rate, about 8% false alarm at 5%). On failure, raise runs to 5 or the threshold to 25%.
- **Q-5** Which models are targets by default? Recommendation: the session's model and the smallest model the user runs the skill on.
- **Q-6** Are a 0.6 fresh-recall plateau and a run cap of 6 tool calls or 120 seconds right? Recommendation: yes, but skip rewording when the original's fresh recall is below 0.3, since indirect firing measures 15–20% and wording adds about 5 points.
- **Q-7** Should packaging refuse a skill with no verdict, or one marked regressed? Recommendation: no; label it in the reply and the ledger, and let a person decide.
- **Q-8** When may built skills carry client-specific frontmatter (`disable-model-invocation`, `when_to_use`)? Recommendation: only for clients the user targets, with a checker warning, after a spike confirming claude.ai uploads and Kiro accept them (today's validator rejects them).
- **Q-9** Does the grader agree with a person? Recommendation: the user grades 30 runs blind; trust the uplift label only at 27 or more agreements, otherwise move assertions into scripts or tighten the grader.
- **Q-10** Which job plugin lists `writing-skills` beside `nikovirtala-skills` (`68tc737r`)? Recommendation: product-development (`cndemsk5`), with a README row (`phhf09wb`); it installs alone either way (`rzqy046d`). Two skills with one trigger compete, so list where Anthropic's skill-creator can be turned off.

Answered on Dec 8, 2026, to be recorded with adr. Q-1: the skill is `writing-skills`, the gerund form Anthropic's best practices suggest. Q-2: the scripts are Node, with no dependencies and a `.test.mjs` beside each, like this repository's other skills; this ports about 1,360 lines that upstream keeps in Python (the viewer generator, report, description improver, packager and helpers) besides the 1,300 the design rewrites anyway.

Once accepted, these decisions go to ADRs: done means uplift against the baseline, kept in the ledger; the integer per-case verdict rule; assertions frozen before proof runs; a trigger harness with a real install and a positive control; the description voice (trigger condition first, no workflow); the fork, with its scripts in Node; and person-gated changes only.
