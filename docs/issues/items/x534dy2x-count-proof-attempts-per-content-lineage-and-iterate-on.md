# Count proof attempts per content lineage and iterate on smoke runs

## Goal
Stop repeated proofs from inflating "uplift shown". Drafting iterations use smoke runs, and each ledger proof entry records which attempt it is since the cases were frozen.

## Notes
The flowchart in docs/design/writing-skills.md loops Prove it → Write the delta until uplift is shown. Each proof takes fresh runs, but retrying until one passes is BiPA's selection effect again, one level up. The Cost section already says drafting uses smoke runs; nothing requires it.

"uplift shown on attempt 4" and "on attempt 1" should read differently in the report and the ledger. The attempt count resets when the cases hash changes.

## Done when
The design requires smoke runs for drafting iterations and a proof only when the writer considers the delta finished. Each proof ledger entry records its attempt number for the current cases hash, and the proof report shows it. The design-docs check and markdownlint pass.
