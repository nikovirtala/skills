# Write writing-skills' scripts in Node

## Context
writing-skills forks Anthropic's skill-creator, whose scripts are 2,661 lines of Python (design question Q-2). The design rewrites about 1,300 of them anyway: the checker, the verdict step and the trigger eval. This repository's other skills keep their scripts as Node .mjs files with tests beside them, and CI runs node --test and markdownlint; Python could still be tested from Node, as error-logging's templates are.

## Decision
writing-skills' scripts are Node .mjs files that use only Node's standard library, each with a .test.mjs beside it. The upstream Python is ported, not kept.

## Scope
writing-skills/scripts/, writing-skills/eval-viewer/generate-review.mjs and their tests.

## Consequences
One language runs across the skill and the repository, tested by node --test. About 1,360 upstream lines are ported (the viewer generator, report, description improver, packager and helpers), and upstream fixes to them are ported by hand from now on. The viewer page stays upstream's HTML.
