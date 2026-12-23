# Prove code-review on real pull requests with known misses

## Context
The draft's proof was inconclusive. Its made-up cases change at most 58 lines, and the model finds their planted bugs without the skill. Real pull requests in this repository and kiro-remote have misses that were found later.

## Decision
code-review is proved on past pull requests as they stood before a known miss was found, with clean ones beside them to show false alarms. The cases first run without any skill, and only what those runs miss becomes advice on finding bugs. The alternatives were larger made-up cases, and using the skill and counting.

## Scope
code-review's evals and their ledger.

## Consequences
The cases show bugs nobody planted, but there are few and they come from one owner's repositories. They don't test the subagent, the rounds or the review file, which only use will.
