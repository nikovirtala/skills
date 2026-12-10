<!-- Changed from Anthropic's skill-creator (anthropics/skills b9e19e6f, Apache License 2.0): built from SKILL.md's Claude.ai and Cowork sections, with what each environment can measure. -->

# Environments

Read this when you are not in Claude Code with its CLI: in claude.ai, in Cowork, without subagents or without a display.

## What each can measure

| Environment | Proofs | Trigger evals | Viewer |
| --- | --- | --- | --- |
| Claude Code with its CLI | `claude plugin eval`, or subagents | `trigger-eval.mjs` | a local server |
| Cowork | subagents | no CLI: unmeasured | `--static` page |
| claude.ai | no subagents: unmeasured | unmeasured | results in the conversation |

## Without subagents (claude.ai)

You wrote the skill and would run it yourself, so no run is independent and nothing is measured. Label every result **unmeasured** and name the stages you skipped: the gap runs, the proof, the calibration and the trigger eval.

- Run each case yourself, one at a time, following the skill; skip the baseline runs.
- Show each case's prompt and output in the conversation, and save files the user must see where they can download them. Ask for feedback inline.
- Skip the verdict, the blind comparison and the trigger eval. Scope, the gap list from your own reading, the checker and packaging all still work, since they need only Node and a filesystem.

## Cowork

Subagents work, so proofs run as in `proving.md`; if they time out, run cases in series. There is no display: write the viewer with `--static <file.html>` and give the user the link. Its "Submit All Reviews" button downloads `feedback.json`; read it from there. Generate the viewer before you judge the outputs yourself. There is no `claude` CLI, so triggering is unmeasured.

## Updating an installed skill

Keep the directory and the `name` unchanged: `research-helper` packages as `research-helper.skill`, not `research-helper-v2`. Copy a read-only installed skill to `/tmp/<name>/`, edit and package there, and stage any manual packaging in `/tmp/` before copying it out.
