# Writing the delta

Read this when drafting or editing a skill's body, description, references or scripts. Write only what the gap list asks for: the skill is the difference between what the agent does unaided and what the user needs.

## The inclusion test

Every line answers a failure on the gap list or a decision the agent faces, or it is cut. In agentskills.io's words: "Would the agent get this wrong without this instruction?" Explanations of what the model already knows, motivation, and restated defaults go.

## The description

The description is all the model sees when it decides whether to load the skill.

- **Trigger condition first, in the user's words**: "Use when the user asks for release notes, a changelog, or what shipped." The key use comes first.
- **Near-miss exclusions**: "Not for commit messages or pull request descriptions." Name the requests a neighbouring skill should get.
- **Never the workflow.** superpowers saw an agent do one review instead of two because the description summarised a two-review process: the agent followed the description and skipped the body.
- Quote it in YAML, keep it under 1,024 characters, and make it distinctive among the neighbours.

This sides with the open specification against the "third person" rule some platform docs give.

## The body

- **Decision points first**: what the agent must decide, with the signal for each choice.
- **Gotchas as wrong/right pairs**, each from a case whose baseline showed the failure. Name the case in the proof report.
- **A completion gate** that asks for checkable evidence ("the test output shows 0 failures"), not a feeling of being done.
- **Each reference named with when to read it**, one level deep: a reference never sends the agent on to another reference.
- **Fragile steps as scripts** with `--help`, which never prompt and print versioned JSON where an agent reads the output.
- **Prohibitions only for rules skipped under pressure** ("Match the form to the failure", superpowers). Elsewhere, say what to do.
- **What must survive compaction comes first**: the stage, the paths, the one rule that matters most.

Write timeless text: no "currently", "recently", "today's" or "as of" a year. A fact that changes goes in a reference with its source, or in memory.

## Size

There is no line-count target; sources disagree. `check-skill.mjs` warns past 500 lines or 5,000 tokens (characters / 4), and the proof cuts sections that move no case. A reference over 100 lines opens with a table of contents.

## Frontmatter

Only the specification's fields: `name`, `description`, and where needed `license`, `compatibility`, `metadata` and `allowed-tools`. No client-specific field (`disable-model-invocation`, `user-invocable`, `model`, `hooks`): a built skill installs alike in every client. User invocation, where wanted, comes from a command or pointer outside the skill.

## Iterating

Draft against smoke runs: each case once with the skill. Read the transcripts, not only the assertions. Edits come from failing cases; work every run repeats becomes a script. A proof runs only when you consider the delta finished, because every proof counts as an attempt.

After two iterations with stalled pass rates, propose an edit that only deletes: the extra text is often what holds the score down.

## Done

`node scripts/check-skill.mjs <skill>` reports 0 errors, smoke runs pass, and every line answers the gap list or a decision.
