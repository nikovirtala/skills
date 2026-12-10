# Keeping a skill

Read this after any change to a skill, its cases or its targets, when a new model or target arrives, before packaging, and when a skill shows no uplift.

## What the skill keeps

`evals/scope.json` (type, invocation, targets) and `evals/ledger.jsonl` (one entry per proof, held-out run, trigger eval and stability check) are committed with the skill. Packaging leaves `evals/` out. The ledger holds numbers, ids and hashes only; outputs and transcripts stay in `<skill>-workspace/`.

The content hash covers every file outside `evals/`; the cases hash the development case folders; a trigger entry also keeps a hash of the neighbouring skills' names and descriptions, which is all the model sees of them when it routes. Each entry records the model and client that ran it.

## After every change

Run `node <writing-skills>/scripts/check-skill.mjs <skill>`. Its ledger findings tell you what to offer:

- **No verdict on the current content and cases** (or none for a target model): say so and offer a rerun at the right tier. Run on a target model with no verdict, say so before anything else.
- **Neighbours changed since the latest trigger eval**: offer to rerun it; recall can cross 0.6 without the skill changing.
- **A client unmeasured**: name it; never infer it from another client.

Never schedule a rerun. Give the one command any CI can run:

```bash
node <writing-skills>/scripts/aggregate-benchmark.mjs <skill> --rerun --model <model> --max-cost-usd 20
```

`--model` and `--max-cost-usd` are required: the command refuses a call without them before it runs anything, so the CI command it prints is always complete. A general-purpose skill is rechecked on a new model when the user chooses; the ledger shows which models proved it.

## What a rerun finds

Every change comes back as a diff covering one concern, applied only when the user accepts it.

- **Regression**: the skill is regressed. Bring a fix-or-revert diff. Releasing it anyway is the user's call.
- **No uplift**: propose cutting the sections whose gotchas came from cases now saturated; propose retiring the skill only if it shows no uplift on any target (or, without targets, on the model in use).
- **Uplift shown**: a ledger entry, nothing more.

## Packaging

```bash
node <writing-skills>/scripts/package-skill.mjs <skill> [<output-dir>]
```

It writes `<name>.skill` without `evals/` or the workspace, and refuses a folder without exactly one SKILL.md or with the specification's errors. It never refuses for the verdict: when the skill is unproven or regressed, say so in your reply and package it.

## Updating an installed skill

Keep its directory and `name` unchanged. The installed path may be read-only: copy it to a writable place (`/tmp/<name>/`), edit and package from the copy. Its previous version is the baseline of its next proof.
