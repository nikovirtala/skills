# Take each skill's target models from the user, with no default

## Context
writing-skills releases a skill only with a verdict on each of its target models, 30 runs per model (design question Q-5). Skills help weaker models most and small models trigger skills least, so the targets decide both the cost and what a verdict can show.

## Decision
There are no default targets. The user names each skill's target models and clients at the Scope stage, and writing-skills never chooses them (design requirement SC-47).

## Scope
writing-skills' Scope stage, each skill's evals/scope.json and the release tier.

## Consequences
Release cost follows the user's choice, and no model is checked that nobody named. Each new skill asks one more question.
