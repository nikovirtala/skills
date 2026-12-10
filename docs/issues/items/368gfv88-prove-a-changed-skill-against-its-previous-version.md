# Prove a changed skill against its previous version

## Goal
Let writing-skills record a proof of a changed skill against its previous version (SC-18) on both runners. Today a skill that already has a proof can be edited, smoke-tested and checked, but the proof of its new content can't be recorded.

## Notes
- Subagents: `references/proving.md` runs the snapshot as `old_skill/`, but `runner.mjs` `fromWorkspace()` never marks those runs as the previous version. `aggregate-benchmark.mjs` `record()` reads `runsDoc.baseline_kind`, which nothing sets, so the baseline is recorded as `none` and `refusal()` rejects it: "this skill has a proof on earlier content but none on this content: compare against the previous version (--baseline-runs), not no skill (SC-18)". Reproduced on a throwaway skill at 35e12fd. Passing `--baseline-runs` with the same iteration folder gets around it, but that is a hack.
- claude plugin eval: proving.md's by-hand commands need `<plugin-with-new-version>` and `<plugin-with-snapshot>`, and nothing builds them: `buildPlugin()` is only called from `--rerun` and `trigger-eval.mjs`. `--rerun` compares against no skill only (`--ablation with-without`).
- The same gap blocks `--replaces` (a skill compared against the skill it replaces, such as writing-skills against Anthropic's skill-creator).
- A baseline run on its own runs under `--ablation none`, where the skill-fired indicator is scored: see "Leave the skill-fired indicator out of single-arm proofs".

## Done when
- `fromWorkspace()` marks an iteration with `old_skill/` runs as the previous version, and a test records such an iteration for a skill with a proof on earlier content, without `--baseline-runs`.
- One command proves a changed skill against a snapshot of its previous version, or against the skill it replaces (`--replaces`), through claude plugin eval: it checks `--model` and `--max-cost-usd` first, freezes, builds both temporary plugins with the skill's cases and `scope.json`'s tools, runs both sides, copies the runs into the iteration and records the proof. A test covers it with a recorded result.
- proving.md documents it, and its by-hand commands say what builds the plugins.
- `node --test`, check-skill on writing-skills, check-design `--refs`, markdownlint, adr verify and issues verify pass.
