# Tell a flaky trigger harness apart from a blind one

## Goal
Give the positive control different messages for 0 of 3 triggers (the harness cannot see the skill) and 1–2 of 3 (it can, but explicit invocation is flaky), still reporting no scores in either case.

## Notes
SC-28 stops the eval unless all three control runs trigger, with "harness cannot detect this skill". That message is only true at 0 of 3; at 1 or 2 the harness detects the skill and the problem lies elsewhere (the cap, the model, the explicit prompt). The stop itself is right.

## Done when
The design and SC-28 give separate messages for 0 of 3 and for 1–2 of 3, both reporting no scores. The design-docs check and markdownlint pass.
