# Leave the skill-fired indicator out of single-arm proofs

## Goal
Keep claude plugin eval's skill-fired indicator out of a proof's assertions when each side runs in its own `--ablation none` call, so a skill compared against a differently named one gets no free lead.

## Notes
- Under `--ablation with-without` the `tool_used: Skill` grader is `scored: false`, and `runner.mjs` `fromPluginEval()` leaves it out. Under `--ablation none` claude plugin eval scores every grader ("under --ablation none nothing is excluded", https://code.claude.com/docs/en/plugin-evals), so `fromPluginEval()` counts it as an assertion. In the spike's result the grader also carries `withOnly: true`.
- With `--replaces`, writing-skills' cases match the skill by name (`input_match` on writing-skills), so the replaced skill fails the indicator in every run and *W* − *B* gains *r* per case. In asks-for-targets (one assertion plus the indicator, *a* = 2) *T* is 2, so the indicator alone wins the case at 3 runs.
- Against a previous version of the same skill both sides pass it: no bias, but *a* grows by one and *T* can rise.
- Until this is fixed, don't record a `--replaces` proof.

## Done when
- `fromPluginEval()` keeps the skill-fired indicator among the indicators, not the assertions, in single-arm results too; a test on an `--ablation none` result shows *a*, *W* and *B* without it.
- The calibration draw never offers the indicator as an assertion to judge.
- `node --test`, check-skill on writing-skills, check-design `--refs`, markdownlint, adr verify and issues verify pass.
