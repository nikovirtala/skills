# Phase 0: Test powers in Kiro

## Goal
Answer, in Kiro itself, the three questions the design moved to the plan: does Kiro follow symlinked skills in a power (Q-4), which keywords activate each plugin (Q-3), and what happens when two installed powers carry the same skill (Q-8). Every outcome is covered by the design; the test picks between PL-16 and PL-17 and settles the keyword lists.

## Notes
Closes Q-3, Q-4 and Q-8 of the [design doc](docs/design/plugins.md) (Open questions).

## Done when
An accepted decision chooses where the powers live: powers/<name>/ on main with symlinks (PL-16) or a generated branch per power (PL-17). Each plugin's keyword list has been tried in Kiro and is recorded. The results are reported to the Kiro team.
