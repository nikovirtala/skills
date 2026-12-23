# Review fixes as new code and stop after three rounds

## Context
On kiro-remote#49 the fixes were reviewed only when the owner asked. Anthropic saw one pull request go through more than fifty agent-to-agent rounds before it capped them at three. On skills#44 a fourth round still found real defects.

## Decision
The author fixes the findings the main agent accepts, and the reviewer checks the fixes as new code, looking only at what changed. With a must-fix finding open after the third round, the main agent stops and asks the owner, who may order another. The alternatives were one fix pass without a second check, and reporting findings without fixing them.

## Scope
The code-review skill, and the review sections of the skills that point to it.

## Consequences
Nobody is told a change is ready while a changed line in it is unreviewed. What the first round missed outside the fixes stays missed.
