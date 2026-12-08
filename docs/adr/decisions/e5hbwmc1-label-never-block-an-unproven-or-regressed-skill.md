# Label, never block, an unproven or regressed skill

## Context
writing-skills records each skill as proven, unproven or regressed (design question Q-7). A block could sit in packaging or in this repository's CI, but verdicts are not checked for noise (Q-4), and the design-docs skill has humans decide while agents keep the books.

## Decision
Neither packaging nor CI refuses a skill for its verdict. The reply, the ledger and the pull request diff show the skill's state, and a person decides (design requirement SC-48).

## Scope
writing-skills' package-skill.mjs and Keep it stage, and this repository's tests.

## Consequences
A noisy verdict cannot block a merge, and a regressed skill can ship if nobody reads its label. Blocking regressed skills stays a small change if verdict stability is measured later.
