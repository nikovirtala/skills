# Design document: writing-skills, an evidence-first skill-creator

Drafted Dec 8, 2026; revised after a fresh-agent review, and again on Dec 10, 2026 for eight review issues. Below, "skill-creator" means Anthropic's.

skill-creator is the skill agents use to write, test and improve skills. This design rebuilds it as writing-skills around one rule: a skill is done when it has beaten the same agent without it, with the evidence kept beside it. Today's version drafts before testing, calls 4–6 runs a benchmark and can report 0% triggering without warning.

## Context and scope

**What exists.** skill-creator at anthropics/skills commit [`b9e19e6f`](https://github.com/anthropics/skills/tree/b9e19e6f44773509fbdd7001d77ff41a49a486c1/skills/skill-creator) (20 Apr 2026), the newest to touch it, is 5,654 lines: a SKILL.md body of 481 lines (32,626 characters, about 8,200 tokens), three subagent prompts, a 430-line `references/schemas.md`, a browser viewer and nine Python scripts. It drafts the skill, runs 2–3 test prompts once with and without it, grades and revises, then can tune the description.

**What the research found** (the report "What makes agent skills excellent", 8 Dec 2026):

- **Excellent skills are small, tested deltas,** proven against a no-skill baseline. Curated skills added 16.6 points on SkillsBench, yet in its first version hurt 16 of 84 tasks.
- **Triggering fails more often than content.** Vercel's skill was never invoked in 56% of cases. "Pushy" wording added 5.2 points to indirect firing; a session-start hook took it from 15% to 62%.
- **skill-creator's evaluation design is sound, its practice is not.** It drafts before testing, tests one model, runs 2–3 cases once and has no gotchas; its trigger harness installs the skill as a command, and four user reports say it scores 0% recall whatever the description ([#87915](https://github.com/anthropics/claude-code/issues/87915), [#32184](https://github.com/anthropics/claude-code/issues/32184), [#60826](https://github.com/anthropics/claude-code/issues/60826), [#62831](https://github.com/anthropics/claude-code/issues/62831); status unconfirmed).
- **Human-gated eval loops are standard practice.** Autonomous rewriting gained 0.1 points under the one independent audit, at 16% more tokens.

**What we are building.** A fork of that commit, changed in place. It keeps the viewer page, subagent prompts, case-folder format and `evals.json` handling, rewrites SKILL.md, ports the scripts to Node (Q-2) as `check-skill.mjs`, `aggregate-benchmark.mjs` (verdict and ledger) and `trigger-eval.mjs`, and adds the `evals/` files every built skill gets. `claude plugin eval`, `/skill-doctor` and Anthropic's upstream copy are out of scope.

**This repository.** Every skill sits at the root and installs on its own (decision `rzqy046d`), is in the `nikovirtala-skills` plugin (`68tc737r`) and may join job plugins (`cndemsk5`), and is listed in the README's tables (`phhf09wb`). Its scripts are Node `.mjs` with `.test.mjs` beside them, and CI runs only `node --test` and markdownlint on every Markdown file.

**Sources.** [skill-creator](https://github.com/anthropics/skills/tree/main/skills/skill-creator); the [Agent Skills specification](https://agentskills.io/specification) and its guides on [best practices](https://agentskills.io/skill-creation/best-practices), [evaluating](https://agentskills.io/skill-creation/evaluating-skills) and [descriptions](https://agentskills.io/skill-creation/optimizing-descriptions); Anthropic's [best practices](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices), [Claude Code skills docs](https://code.claude.com/docs/en/skills) and [Lessons from building Claude Code](https://claude.com/blog/lessons-from-building-claude-code-how-we-use-skills); [superpowers writing-skills](https://github.com/obra/superpowers/blob/main/skills/writing-skills/SKILL.md); [Pocock's writing-for-agents](https://github.com/mattpocock/skills/blob/main/skills/productivity/writing-for-agents/SKILL.md); AWS's [DevOps Agent](https://aws.amazon.com/blogs/mt/best-practices-for-writing-aws-devops-agent-skills/) and [Strands Evals](https://aws.amazon.com/blogs/machine-learning/evaluate-skill-equipped-agents-with-strands-evals-and-amazon-bedrock-agentcore/) posts; [SkillsBench](https://arxiv.org/abs/2602.12670v2), [BiPA](https://arxiv.org/pdf/2610.37201), [Vercel](https://vercel.com/blog/agents-md-outperforms-skills-in-our-agent-evals) and [the hook study](https://towardsdatascience.com/a-session-start-hook-raised-claude-code-skill-firing-from-15-to-62/).

## Why a design doc

The bugs are easy; three contested trade-offs are not. **Rigour against cost:** how much evidence (cases, repeats, models, fresh queries) is enough to call a result uplift? **Concision against coverage:** skill-creator orchestrates subagents, formats and four environments, yet its 8,200-token body contradicts its teaching. **Automation:** the evidence favours human-gated loops, leaving which edits a person approves and when reruns happen. The guidance also disagrees on description voice, tone and length, and the skill must take a side.

## Goals and non-goals

### Goals

- A skill is done only once it has beaten its baseline (no skill, or its previous version), with the evidence beside it: on each target model, or for a general-purpose skill on the models that proved it.
- The gap is found before writing: the content answers the failures the baseline shows.
- Triggering is measured with the real skill among its neighbours, a blind harness says so instead of reporting 0%, and a skill that rarely fires gets a routing recommendation.
- A change to the skill, its cases or its targets brings a rerun offer, and regressions and dead weight come back as proposals a person approves.
- writing-skills meets its own standards: a body under 5,000 tokens, gotchas, a clean run of its checker.
- Built skills keep to the open specification's fields, like every skill in this repository.

### Non-goals

- Autonomous self-improvement, as GEPA and SkillOpt offer: no edit lands unseen.
- Publication-grade statistics; the verdict is an integer sign rule for small samples.
- Turning production signals (review comments, logs) into cases automatically.
- A second runner where the platform has one: runs go through `claude plugin eval` wherever it can (Q-3), and writing-skills keeps only the bookkeeping.
- Redesigning the review viewer, or auditing third-party skills.

## Overview

writing-skills is a fork of skill-creator's synced revision. Its SKILL.md is rewritten as a short router over six stages: **Scope, Find the gap, Write the delta, Prove it, Route it and Keep it.** Each stage has a done condition and a reference file, read only at that stage.

The verdict step, in `aggregate-benchmark.mjs`, turns graded runs into per-case verdicts from integer pass counts (uplift shown, no uplift, regression, inconclusive) and appends them to `evals/ledger.jsonl`. The ledger and `evals/scope.json` close the loop: reruns are compared with them, and findings come back as diffs a person accepts.

The main changes: baseline runs before writing; proofs of 5 cases × 3 runs; trigger evals on the real skill, routing below a recall plateau; a body under 5,000 tokens.

**The weakest part** is whether the assertions and the LLM grader measure what matters: the same agent writes the cases and an LLM grades them, so a verdict can be stably wrong. It is proved wrong if a person judging 30 graded assertion results blind agrees with the grader on fewer than 27 (SC-49), or would not care if the assertions they judge failed (SC-58). The second risk is that 5 cases × 3 runs may not give the same verdict twice; nothing reruns an unchanged skill, so only a stability check on request would notice (Q-4).

## Detailed design

```mermaid
flowchart LR
  S[Scope] --> G[Find the gap: baseline runs first]
  G -->|baseline passes every case| X[Stop: no skill needed, or harder cases]
  G --> W[Write the delta: smoke runs]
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

It checks a skill is the right container: always-needed knowledge goes in AGENTS.md (Vercel: 100% against the skill's 53%), must-hold rules in hooks, deterministic steps in scripts, fast-changing facts in memory (AWS). If not, it says so and stops. Type, invocation and targets go to `evals/scope.json`. The user names the target models and clients, or none: a skill with no targets is general-purpose, written for whichever model runs it, and a skill with targets is held to each of them (SC-47). A client is evidence only where a run happened: every ledger entry records the client it ran in. Claude Code measures proofs and trigger evals; Cowork, which has subagents, measures proofs; claude.ai has no subagents (SC-35) and Kiro no runner, so they measure neither. A named client with no entry on the current hashes is labelled unmeasured, for proofs and triggering apart, in reports and checker output, never inferred from another client (SC-60). **Trade-off:** one more question up front, for the right defaults from the first run.

### Find the gap

writing-skills writes at least 5 realistic cases in the user's words, one an edge case, each with an expected outcome and at least one *guard* assertion written from it before any run, so a regression has something to fail. It runs each once without the skill, reads the transcripts, and writes a gap list: each failure, its case, and where it went wrong. Each failure becomes a *failure* assertion and a source of gotchas. If the baseline passes every case, the skill is not needed or the cases are too easy, and writing-skills says which.

These runs feed the gap list only; the proof never reuses them (SC-21). Without subagents they are unmeasured (SC-35). **Trade-off:** five runs before the first draft, so content rests on observed failures and empty skills are caught unwritten.

### Write the delta

`references/writing.md` teaches, with sources:

- **Inclusion test.** Every line answers a failure on the gap list or a decision the agent faces, or it is cut. In agentskills.io's words: "Would the agent get this wrong without this instruction?"
- **Description.** Trigger condition first, in the user's words ("Use when …"), with near-miss exclusions ("Not for …"), the key use early, quoted YAML under 1,024 characters. Never the workflow: superpowers saw an agent do one review instead of two because the description summarised a two-review process. This sides with the open specification against the platform docs' "third person" rule.
- **Body.** Decision points first; gotchas as wrong/right pairs; a completion gate needing checkable evidence; each reference named with when to read it; fragile steps as scripts with `--help`; prohibitions only for rules skipped under pressure (superpowers' "Match the Form to the Failure"); what must survive compaction first.
- **No line-count target.** Sources disagree (20, 200–400 and under 500 lines); the checker warns past 500 lines or 5,000 tokens, and the proof cuts sections that move no case.

For the checker, the *body* is everything after the frontmatter, a *reference* any other `.md` file SKILL.md names, a *script* a file in `scripts/` run as a command (a Python `__main__` entry or a Node entry point, not a test), and *time-sensitive wording* "currently", "recently", "nowadays", "today's", "these days" or "as of" plus a year.

### Prove it

| Tier | Cases | Runs per configuration | Models | What it may be called |
| --- | --- | --- | --- | --- |
| smoke | 1 or more | 1 | the session's model | "smoke", never uplift |
| proof | 5 or more | 3 | the session's model | its verdict |
| release | 5 or more | 3 | each target model, for skills that have them | its verdict for each model |

A proof is 30 runs, where today's default is 4–6. A release on two models is 60. A general-purpose skill has no release tier: its proofs, each recorded with the model that ran it, are its evidence.

**Running and grading.** `claude plugin eval` runs the case folders with the skill installed, locally or in CI; without its CLI, subagents run them, as today (Q-3). The grader stays: evidence for every pass, critique of weak assertions; scripts check what they can. The grader is calibrated once, on the first real proof: the user judges 30 random graded assertion results blind; below 27 agreements, those assertions become scripts or the prompt is tightened, and the check repeats. Agreement tests only the grader, so beside each judgement the user also answers "would you care if this assertion failed?"; each assertion answered no is reported and proposed for deletion. The result is kept in writing-skills' own ledger with the grader's hash (the prompt's with subagents, the judge model's with `claude plugin eval`) and the Claude Code version, and each proof entry's label is computed from the grader hash it records (SC-49).

**The verdict rule.** For a case with *a* assertions and *r* runs per configuration:

- *W* is the number of passes with the skill, summed over the runs, and *B* the same for the baseline.
- The threshold is *T* = max(2, ⌈0.2 × *a* × *r*⌉).
- A case is a **win** if *W* − *B* ≥ *T*, a **loss** if *B* − *W* ≥ *T*, and otherwise a **tie**.
- The verdict is **regression** if any case is a loss; **uplift shown** if at least half the cases (rounded up) are wins and none is a loss; **no uplift** if every case ties; **inconclusive** otherwise.

With *T* at least 2 and at least 20% of the assertion-runs, no single flipped assertion decides a case, and integers leave no floating-point boundary. The step also flags **saturated** cases (both configurations at 95% or more), **slipped** cases (a tie with *W* < *B*), **non-discriminating** assertions (passing in every run of both) and **noisy** cases (one configuration's runs differing by more than half of *a*), and reports tokens and seconds per run.

**Iterating.** Drafting iterates on smoke runs; a proof runs only when the writer considers the delta finished. Each proof entry records its attempt, counted per cases hash and model, because retrying until one passes is the same selection effect one level up: "uplift shown on attempt 4" reads apart from attempt 1. Edits come from failing cases and their transcripts; repeated work becomes a script. When pass rates stall for two iterations, writing-skills proposes an edit that only deletes. Every run of a proof, baseline included, is made after the assertions are frozen and after the last edit, because BiPA shows how selecting on the same runs inflates gains. The viewer stays the human gate on output quality; the blind comparator stays optional.

**Held-out cases, only on request.** Content written against the development cases makes uplift on them close to true by construction, so a verdict on them alone is labelled "development cases only" in the report and the ledger. When asked, a subagent that sees `evals/scope.json` and the user's words but never the body writes at least 2 cases under `evals/held-out/`, with guard assertions before any run. They run at the proof tier on the same content, about 12 runs; the verdict rule judges them, and the report and a `held-out` ledger entry give their result apart.

**Stability, only on request.** A 3-run verdict can be noise, and nothing reruns an unchanged skill. When one will carry weight or looks surprising, the user can ask for a stability check: each configuration runs 9 times per case (about 90 runs), and the verdict is computed for every choice of 3 of the 9 runs, and of 5. If 3-run verdicts differ from the most common verdict more than 10% of the time, the skill's proofs use 5 runs, or *T* widens to 25% if 5-run verdicts differ too; the result goes to the ledger. The practice agrees: superpowers repeats each variant at least 5 times, and BiPA keeps an edit only after a second winning run.

### Route it

Only for model-invoked skills; like today's harness, it needs Claude Code's CLI.

- **Queries.** At least 8 should-trigger queries in the user's words, indirect ones included, and 8 near-miss should-not queries. Nothing is tuned on them, so all are scored.
- **Runs.** `trigger-eval.mjs` builds a temporary skills-directory plugin with the real skill beside the user's neighbouring skills (those `scope.json` lists, else the skill's sibling folders) and runs it through `claude plugin eval` and its `tool_used: Skill` grader (Q-3); the script keeps the bookkeeping (control, scoring, plateau). A run ends at the skill's first invocation (triggered) or at a cap of 6 tool calls or 120 seconds (a miss). A query is triggered when 2 of its 3 runs trigger. Precision and recall are per query; the first-action rate is per run.
- **Positive control.** "Use the `<name>` skill to …" runs three times first; fewer than 3 triggers stops the eval with no scores, turning a silent 0% into an error. At 0 of 3 the message is "harness cannot detect this skill"; at 1 or 2 it is "harness detects this skill, but explicit invocation is flaky", pointing at the cap, the model or the control prompt.
- **Rewrites, only on request.** At most two, on a 60/40 training and validation split, keeping the higher validation accuracy, the earlier on a tie, and confirmed on at least 6 positive and 4 negative fresh queries.
- **Plateau.** If recall on record is below 0.6, writing-skills recommends routing for the user to pick: a pointer in AGENTS.md, CLAUDE.md or Kiro steering, outside the skill; a session-start hook for discipline skills; or user invocation through a client command that calls the skill, kept outside it (SC-36).

**Trade-off:** measuring once leaves the roughly 5 points rewording buys unclaimed unless asked, where a hook buys about 47, and cuts the eval from up to 213 runs to 63.

### Keep it

`evals/scope.json` (type and targets) and `evals/ledger.jsonl` (one entry per proof or trigger eval) are committed with the skill; packaging leaves `evals/` out. A ledger entry, sketched:

```json
{"schema": "skill-ledger/v1", "kind": "proof", "date": "2026-12-08", "model": "claude-sonnet-5-5", "client": "claude-code", "targets": [],
 "content_hash": "sha256:…", "cases_hash": "sha256:…", "grader": "sha256:…", "writing_skills": "sha256:…",
 "attempt": 1, "verdict": "uplift shown", "labels": ["development cases only"],
 "cases": {"groups-by-component": {"a": 4, "r": 3, "W": 11, "B": 5, "with": [4, 4, 3], "baseline": [2, 2, 1],
   "assertions": {"one-heading-per-component": [3, 1], "…": [3, 0]}}},
 "tokens": {"with": 41200, "baseline": 30100}, "seconds": {"with": 52, "baseline": 38}}
```

The content hash covers every file outside `evals/`, the cases hash the development case folders, and a held-out entry its own. A proof entry keeps each case's *W*, *B*, *a* and *r* with the passes of each run and each assertion; *T*, the results, the verdict and its flags are recomputed from them by one function, so a widened *T* re-scores past entries (SC-51). It also records the grader prompt's hash and writing-skills' own content hash as its version (SC-52); a trigger entry records a hash of the neighbouring skills' names and descriptions, what the model sees when it routes (SC-53). The checker warns, and writing-skills offers a rerun, when either hash differs from the latest verdict's, the neighbour hash from the latest trigger eval's, or a target model has no verdict on the current hashes; run on such a model, writing-skills says so (SC-45). A general-purpose skill is rechecked on a new model when the user chooses; the ledger shows which models proved it. It never schedules a rerun, but gives one command any CI can run. A regression marks the skill regressed and brings a fix-or-revert diff; releasing anyway is the user's call (SC-48). No uplift brings a proposal to cut sections whose gotchas came from now-saturated cases, or to retire the skill if it no longer shows uplift on any target, or, without targets, on the model in use. A stable result is a ledger entry only. Every change is a diff covering one concern.

### The runner (Q-3)

The rule: if `claude plugin eval` reports per run and per grader, proofs run through it, otherwise through subagents; if its `tool_used: Skill` grader counts an invocation anywhere and takes neighbouring skills, `trigger-eval.mjs` keeps only the bookkeeping, otherwise it runs `claude -p`; if extra files in `evals/` break the CLI, `scope.json` and the ledger move.

**Answer, from a spike on Dec 10, 2026** (Claude Code 2.1.337, `claude-sonnet-5-5`, haiku judge): 5 design-docs cases in a temporary skills-directory plugin beside 5 neighbouring skills, `--runs 1`, both arms, 10 runs for $0.75 at list price.

- `aggregate-result.json` gives each run's graders under `cases[].arms.with[]` and `.without[]`, each with `passed` and `scored`; the `tool_used: Skill` indicator is `scored: false`, so the assertions are the scored graders. Runs carry `costUsd` and `durationSeconds` but no tokens, which the trace's last line holds. **Proofs run through `claude plugin eval`**, its no-plugin arm as the baseline of a new skill.
- The two near-miss queries invoked `spike:plan-work` and `spike:documentation` and the design-docs grader failed them, while the three positives, an indirect one included, passed. **`trigger-eval.mjs` keeps only the bookkeeping**: one case per query under `--ablation none`, the skill fired by that grader and the first action by a regex over the trace.
- Runs don't stop at the first Skill call. Trigger runs with the skill averaged 64,200 tokens (31,900–123,200), 34 s (10–91 s) and $0.10, so a 63-run trigger eval costs about 4 million tokens and $6. The 120-second cap held; `max_turns: 6` let one run reach 9 turns without an error. SC-43 is a SHOULD: on this path the cap stands in for the early stop.
- `evals/scope.json` and `evals/ledger.jsonl` beside the case folders loaded every case without a warning, so they stay in `evals/`.

Where there is no CLI (claude.ai, Cowork), subagents run proofs as upstream does. One call site in the scripts picks the runner, so nothing else knows which ran.

### The shape of writing-skills

```text
writing-skills/
├── SKILL.md         stages, done conditions, rules for every stage, gotchas
├── references/      scoping, writing, cases, proving, routing, keeping, environments (.md)
├── agents/          grader, comparator, analyzer (each gains a table of contents)
├── scripts/         check-skill.mjs, aggregate-benchmark.mjs (verdict, ledger), trigger-eval.mjs,
│                    improve-description.mjs, package-skill.mjs, generate-report.mjs, skill.mjs
│                    (shared reading and hashing; each with a .test.mjs, each command with --help)
├── eval-viewer/     viewer.html unchanged, generate-review.mjs ported
└── evals/           its own scope, cases and ledger
```

Run mechanics (spawning, timing, grading formats, viewer commands, description steps) move to `proving.md` and `routing.md`, the claude.ai, Cowork and saving branches to `environments.md`, formats to `cases.md`, and the padding goes. **SC-1 in practice:** the body with all six stages and done conditions, the rules, nine gotchas (from timing capture to never installing a skill as a command) and the reference table is 8,319 characters, about 2,080 tokens.

**Proposed description:** "Use when the user wants to create a skill, turn a workflow into one, improve or fix a skill, test whether a skill helps, or find out why a skill doesn't trigger. Not for running a skill, or for writing CLAUDE.md or AGENTS.md." Its own cases include "turn this conversation into a skill" and "my skill never triggers", and the new version must show uplift against the current one before replacing it.

**What the fork costs.** SKILL.md is rewritten, so upstream changes are read and ported by hand: five public commits from October 2025 to April 2026, about five changes a year.

## Requirements

"The checker" is `scripts/check-skill.mjs`, "the verdict step" `scripts/aggregate-benchmark.mjs`.

- **SC-1** The SKILL.md body MUST stay under 5,000 tokens, counted as characters ÷ 4.
- **SC-2** writing-skills MUST pass its own checker with no errors.
- **SC-3** Every reference over 100 lines MUST open with a table of contents.
- **SC-4** SKILL.md MUST name each reference with the condition for reading it.
- **SC-5** The checker MUST report as errors: unparseable frontmatter, a name breaking the specification or differing from its folder, a description over 1,024 characters, a reference over one level deep.
- **SC-6** The checker SHOULD warn about: a body over 500 lines or 5,000 tokens, no gotchas in a body over 100 lines, a description not opening with a trigger condition, time-sensitive wording, a long reference without contents, a script without `--help`, a client-specific frontmatter field.
- **SC-7** The checker MUST offer `--json` output as a `skill-check/v1` document.
- **SC-8** The checker MUST warn when the current content and cases hashes lack a verdict for a target model, or on any model for a skill without targets, or the neighbouring skills' hash differs from the latest trigger eval's.
- **SC-9** For a new skill, writing-skills MUST run the cases without the skill before writing the body.
- **SC-10** When the baseline passes every case, writing-skills MUST say so before writing a skill.
- **SC-11** The proof report SHOULD name, for each gotcha, the case whose baseline showed the failure.
- **SC-12** Descriptions writing-skills writes MUST open with the condition for using the skill.
- **SC-13** Descriptions writing-skills writes MUST NOT list the skill's steps.
- **SC-14** writing-skills SHOULD classify each skill by type and state the defaults it takes from it.
- **SC-15** For an orchestration skill, writing-skills SHOULD propose user invocation through a command or pointer outside the skill.
- **SC-16** For a rule that must always hold, writing-skills SHOULD propose a hook or a script over prose.
- **SC-17** A proof MUST run at least 5 cases with at least 3 runs per configuration.
- **SC-18** A proof MUST compare against no skill for a new skill, against the previous version for a changed one until the changed content has a proof, and against the skill it replaces for a skill that replaces another (`--replaces`).
- **SC-19** The verdict step MUST decide each case from integer pass counts by the rule in "Prove it", never from pooled runs.
- **SC-20** Results below the proof tier MUST be labelled smoke, never uplift.
- **SC-21** Every run in a proof, baseline included, MUST follow the freezing of the assertions and the last edit.
- **SC-22** The verdict step MUST flag saturated cases, slipped cases and non-discriminating assertions.
- **SC-23** After two iterations with stalled pass rates, writing-skills SHOULD propose a deletion-only edit.
- **SC-24** Trigger evals MUST install the skill as a skill, never as a command.
- **SC-25** A trigger run MUST count as triggered if the skill is invoked at any point before it ends.
- **SC-26** A trigger eval SHOULD report the per-run first-action rate separately.
- **SC-27** A trigger eval SHOULD install the user's neighbouring skills.
- **SC-28** A trigger eval MUST run the positive control three times first and report no scores unless all three trigger, saying the harness cannot detect the skill at 0 of 3 and that explicit invocation is flaky at 1 or 2.
- **SC-29** After a requested rewrite, the trigger result on record MUST come from at least 6 positive and 4 near-miss fresh queries unused in it.
- **SC-30** When recall on record is below the plateau, writing-skills MUST recommend routing.
- **SC-31** Every proof and every trigger eval MUST append one entry to `evals/ledger.jsonl`.
- **SC-32** The ledger MUST NOT contain outputs, transcripts or input files.
- **SC-33** Changes found by a rerun MUST reach the user as a diff to accept.
- **SC-34** On a rerun showing no uplift, writing-skills SHOULD propose cutting sections tied to saturated cases, or retiring the skill.
- **SC-35** Without subagents, writing-skills MUST label every result unmeasured and name the stages it skipped.
- **SC-36** Built skills MUST validate against the Agent Skills specification, with no client-specific frontmatter.
- **SC-37** writing-skills MUST read existing `evals/evals.json` files as well as case folders.
- **SC-38** writing-skills MUST NOT rewrite an existing `evals/evals.json` unless asked.
- **SC-39** Each case MUST have an assertion written from its expected outcome before any run.
- **SC-40** A trigger query MUST count as triggered when 2 of its 3 runs trigger.
- **SC-41** writing-skills MUST rewrite a description only when the user asks, and at most twice per trigger eval.
- **SC-42** Between descriptions, the higher validation accuracy MUST win, the earlier on a tie.
- **SC-43** A trigger run SHOULD end at the skill's first invocation or at its cap.
- **SC-44** Each ledger entry MUST record the content hash, cases hash, model, client and targets.
- **SC-45** On a target model with no verdict for the current hashes, writing-skills SHOULD say so and offer a rerun.
- **SC-46** writing-skills' scripts MUST be Node `.mjs` files that use only Node's standard library.
- **SC-47** writing-skills MUST take each skill's target models and clients from the user, who may name none, and never choose them itself.
- **SC-48** When packaging an unproven or regressed skill, writing-skills MUST say so in its reply, and never refuse it for its verdict.
- **SC-49** Every "uplift shown" MUST be labelled uncalibrated unless writing-skills' own ledger holds a blind calibration with 27 of 30 agreements for the grader hash its entry records: the grader prompt with subagents, the judge model with `claude plugin eval`, whose reports name the Claude Code version a calibration ran on when it differs.
- **SC-50** On request, writing-skills SHOULD check a verdict's stability by resampling 9 runs per configuration into every 3-run and 5-run proof.
- **SC-51** Each proof entry MUST record *W*, *B*, *a* and *r* and the passes per run and per assertion for every case, from which *T*, the results, the verdict and its flags are recomputed.
- **SC-52** Each proof entry MUST record the grader prompt's hash and writing-skills' version, its content hash.
- **SC-53** Each trigger entry MUST record a hash of the names and descriptions of the neighbouring skills it ran beside.
- **SC-54** Drafting iterations MUST use smoke runs, with a proof only once the writer considers the delta finished.
- **SC-55** Each proof entry and its report MUST carry its attempt number, counted per cases hash and model.
- **SC-56** A verdict reached on development cases alone MUST be labelled "development cases only" in the report and the ledger.
- **SC-57** On request, writing-skills SHOULD prove at least 2 held-out cases, written by a subagent that never sees the body, with guard assertions before any run, and report them apart.
- **SC-58** The blind calibration MUST ask, beside each of its 30 judgements, whether the user would care if the assertion failed.
- **SC-59** writing-skills MUST report each assertion answered no in a calibration and propose deleting it.
- **SC-60** For each client in `scope.json` with no ledger entry run in it on the current hashes, reports and the checker MUST label that client unmeasured.

## Worked examples

### A new preference skill earns "uplift shown", one case on the boundary

`release-notes` turns merged pull requests into the team's format. It is general-purpose, so its evidence is this proof on `claude-sonnet-5-5`, against no skill; cells give assertions passed per run. No assertion outside `single-pr` passes in all six runs.

| Case (assertions) | With skill | Baseline | *W* − *B* | *T* | Result |
| --- | --- | --- | --- | --- | --- |
| groups-by-component (4) | 4, 4, 3 | 2, 2, 1 | +6 | 3 | win |
| drops-internal-ticket-ids (5) | 4, 5, 5 | 3, 3, 4 | +4 | 3 | win |
| breaking-change-first (4) | 3, 3, 4 | 2, 3, 2 | +3 | 3 | win, on the boundary |
| single-pr (4) | 4, 4, 4 | 4, 4, 4 | 0 | 3 | tie |
| empty-release (5) | 3, 3, 4 | 4, 4, 4 | −2 | 3 | tie |

`breaking-change-first` wins at exactly *T*; one pass fewer would tie. A 10-assertion case at 3 against 1 per run wins at *W* − *B* = *T* = 6, where floating point would call it a tie.

Expected result:

```text
release-notes · proof · claude-sonnet-5-5 · baseline: none · attempt 1
verdict: uplift shown (3 wins, 2 ties, 0 losses of 5 cases)
labels: uncalibrated, development cases only
  single-pr       tie  saturated; 4 assertions pass in every run of both
  empty-release   tie  slipped: 10 passes with the skill, 12 without
cost: with the skill 41,200 tokens and 52 s per run; baseline 30,100 tokens and 38 s
```

The grader has no calibration yet, so the verdict is uncalibrated (SC-49). Asked for held-out cases, a subagent writes two from `scope.json` and the user's words, and they run on the same content:

| Case (assertions) | With skill | Baseline | *W* − *B* | *T* | Result |
| --- | --- | --- | --- | --- | --- |
| links-each-pr (4) | 4, 4, 4 | 2, 1, 2 | +7 | 3 | win |
| skips-revert-pairs (5) | 3, 4, 3 | 3, 3, 3 | +1 | 3 | tie |

Expected result, reported apart:

```text
release-notes · held-out · claude-sonnet-5-5 · baseline: none
verdict: uplift shown (1 win, 1 tie, 0 losses of 2 cases)
labels: uncalibrated
cost: with the skill 39,800 tokens and 50 s per run; baseline 29,400 tokens and 37 s
```

Today's aggregation would pool the development proof into 0.86 against 0.70 (57 and 46 of 66), a +0.17 that hides the slip.

### A description falls short and writing-skills recommends routing

The skill is installed beside 12 neighbours; `scope.json` targets Claude Code and claude.ai. Its 20 queries (10 positive, 10 near-miss) run 3 times each against the description as written: "Use when the user asks for release notes, a changelog, what shipped or notes for a version tag. Not for commit messages or pull request descriptions."

1. **Control:** "Use the release-notes skill to write notes for v2.3" triggers 3 of 3.
2. **Indirect query:** "can you write up what shipped in 2.3? the merged PRs are on main" calls Bash, Read, then the skill: triggered, not first action, where today's harness would have counted a miss.
3. **Score:** 4 of 10 positives trigger in 2 or more of 3 runs; 4 of 30 positive runs have the skill first; no negative triggers.

Expected result, after 63 runs:

```text
positive control: 3/3
queries: 20 (10 positive, 10 near-miss), 3 runs each, no rewrites
precision 1.00, recall 0.40, first action 0.13 (4/30 runs)
recall below 0.6: recommending routing; rewriting only on request
clients: claude-code measured; claude.ai unmeasured
```

writing-skills appends the result to the ledger and offers, changing nothing until the user picks: a line in AGENTS.md ("For release notes, use the release-notes skill"); user invocation through a `/release-notes` command kept outside the skill; model invocation that catches 40% of the positive queries; or a rewrite, which uses the split and a fresh set.

### A new target model finds no uplift

`pdf-forms` has "uplift shown" on `model-a`. The user adds `model-b` to `scope.json`; run on `model-b`, writing-skills finds a target with no verdict and offers a release-tier rerun. Each case has 4 assertions, so *T* = 3.

| Case | With skill | Baseline | *W* − *B* |
| --- | --- | --- | --- |
| fills-checkbox-fields | 4, 4, 4 | 4, 4, 4 | 0 |
| flattens-before-signing | 4, 4, 4 | 4, 4, 4 | 0 |
| handles-encrypted-pdf | 3, 4, 3 | 3, 3, 3 | +1 |
| preserves-fonts | 3, 3, 2 | 3, 3, 3 | −1 |
| multi-page-tables | 4, 3, 3 | 3, 3, 3 | +1 |

Expected result:

```text
pdf-forms · release · model-b · baseline: none · attempt 1
verdict: no uplift (0 wins, 5 ties, 0 losses of 5 cases)
labels: development cases only
  fills-checkbox-fields     tie  saturated; 4 assertions pass in every run of both
  flattens-before-signing   tie  saturated; 4 assertions pass in every run of both
  preserves-fonts           tie  slipped: 8 passes with the skill, 9 without
cost: with the skill 41,300 tokens and 49 s per run; baseline 30,200 tokens and 40 s
previous on model-a: uplift shown (2026-11-02)
```

writing-skills proposes a diff cutting the two sections whose gotchas came from the saturated cases, and applies nothing; with uplift still shown on `model-a`, it does not propose retirement.

### check-skill on skill-creator

`node scripts/check-skill.mjs skill-creator/` on commit `b9e19e6f` is expected to print:

```text
warning  body         481 lines, about 8,200 tokens; keep under 500 lines and 5,000 tokens
warning  description  opens with what the skill does ("Create new skills…"), not when to use it
warning  time         "recently" (line 34), "currently" (line 67), "Today's" (line 302)
warning  gotchas      no gotchas section in a 481-line body
warning  references   no contents in references/schemas.md (430 lines), agents/analyzer.md (274),
                      agents/grader.md (223), agents/comparator.md (202)
warning  scripts      no --help: scripts/package_skill.py, scripts/quick_validate.py
warning  ledger       no evals/ledger.jsonl: the current content has no verdict
0 errors, 7 warnings
```

Exit code 0: skill-creator is valid against the specification; every finding is about quality.

## Alternatives considered

**Do nothing: keep Anthropic's skill-creator.** Free, with Anthropic's updates. But its trigger harness can report 0% recall without warning, its defaults cannot separate uplift from noise, and it drafts before testing, uses one model and has no maintenance loop. Rejected: its main failure is silent false confidence.

**Patch upstream.** Send the harness fix and trimming to anthropics/skills; it helps everyone. But upstream changes arrive as bulk exports with no visible review, the four bug reports show no response, and patches would not reorder the work or add the ledger. Rejected as the design; filing the harness bug upstream is a cheap follow-up either way.

**Rebuild from scratch (the first draft).** A clean start with no inherited text. But it throws away a working viewer, subagent prompts and a case format `claude plugin eval` already reads, and loses line-by-line comparison with upstream. Rejected for the fork, whose scripts are ported to Node (Q-2).

**Adopt superpowers' writing-skills.** It tests first, but has no runner, grader, trigger measurement or ledger; we borrow its pressure scenarios and description rule.

**An automatic optimiser (GEPA or SkillOpt style).** Edits that score better on validation are kept with no person involved. BiPA measured +0.1 on held-out tests, gains reproducible by chance, and 16% more tokens; self-written instructions also widen injection exposure. Rejected, and a non-goal.

**Four skills: write, prove, route, keep.** They would compete in the listing and duplicate the formats; one skill with a reference per stage saves the same context. Rejected.

## Cross-cutting concerns

**Security.** Runs execute the skill's scripts in a temporary project, with only the tools the case allows; neighbouring skills are copied, never downloaded. The checker warns about scripts that fetch and run remote code or read credential paths. Grader, analyzer and the agent proposing edits treat outputs and transcripts as data, never instructions: skill files reached up to 80% injection success in Skill-Inject. No edit lands unseen (SC-33).

**Licence.** skill-creator is Apache 2.0: the fork keeps its `LICENSE.txt`, and each changed file says it was changed.

**Privacy.** Case `files/` are committed, so writing-skills asks before copying in personal data. Outputs and transcripts stay in `<skill>-workspace/`, never packaged. The ledger holds numbers, ids and hashes only (SC-32).

**Observability.** The ledger records verdicts and `benchmark.json` iterations. For real-world triggering it recommends a hook logging skill invocations, as Anthropic uses.

**Agent use.** What must survive compaction comes first in the body; scripts have `--help`, never prompt, and print versioned JSON.

**Cost.** A proof is 30 runs plus 5 gap runs, against today's 4–6; at 30,000–90,000 tokens a run, about 1–3 million tokens per proof iteration plus grading. Drafting uses smoke runs. A trigger eval is 63 runs (up to 213 with requested rewrites) against today's 300; "The runner (Q-3)" gives the measured cost of a run.

## Open questions

None are open. Q-3 is answered under "The runner (Q-3)": proofs and trigger evals run through `claude plugin eval`.

Answered on Dec 8, 2026, each recorded as a decision. Q-1 (`vshpyjy7`): the skill is `writing-skills`. Q-2 (`d22aet12`): the scripts are Node (SC-46). Q-4 (`5d4jnq7r`): the verdict rule is adopted without an up-front stability spike; the check runs only on request. Q-5 (`fqjzj2f5`): there are no default targets; the user names each skill's models and clients at Scope, or none for a general-purpose skill. Q-6 (`swabq4q0`): a trigger eval measures once and recommends routing below 0.6 recall. Q-7 (`e5hbwmc1`): nothing refuses an unproven or regressed skill (SC-48). Q-8 (`pbcheh63`): built skills carry only the specification's fields (`rzqy046d`). Q-9 (`23xk93zq`): one blind calibration of the grader on the first real proof, 27 of 30 to pass (SC-49); a proposed decision (`81d7fe0v`) would supersede it, adding the validity question (SC-58, SC-59). Q-10 (`jn1b7hzj`): `writing-skills` joins no job plugin, like error-logging (`9hnrec60`), and where both are listed Anthropic's skill-creator is turned off by hand.

Once accepted, these decisions go to ADRs: done means uplift against the baseline, kept in the ledger; the integer per-case verdict rule; assertions frozen before proof runs; a trigger harness with a real install and a positive control; the description voice (trigger condition first, no workflow); and person-gated changes only.
