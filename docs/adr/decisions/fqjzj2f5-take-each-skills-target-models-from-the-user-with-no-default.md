# Take each skill's target models from the user, with no default

## Context
writing-skills either holds a skill to target models, releasing it only with a verdict on each, 30 runs per model, or treats it as general-purpose, written for whichever model runs it (design question Q-5). Skills help weaker models most and small models trigger skills least, so the targets decide both the cost and what a verdict can show.

## Decision
There are no default targets. The user names each skill's target models and clients at the Scope stage, or none for a general-purpose skill, and writing-skills never chooses them (design requirement SC-47).

## Scope
writing-skills' Scope stage, each skill's evals/scope.json and the release tier.

## Consequences
Release cost follows the user's choice, and no model is checked that nobody named. A general-purpose skill has no release tier: its proofs, recorded with the model that ran each, are its evidence, and it is rechecked on a new model when the user chooses. Each new skill asks one more question.
