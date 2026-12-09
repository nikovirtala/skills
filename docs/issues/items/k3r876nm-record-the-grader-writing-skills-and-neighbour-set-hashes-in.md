# Record the grader, writing-skills and neighbour-set hashes in ledger entries

## Goal
Record in each ledger entry everything else its result depends on: the grader prompt's hash and writing-skills' own version in proofs, and a hash of the neighbouring skills in trigger evals, with a rerun offer when one changes.

## Notes
SC-49 labels every "uplift shown" uncalibrated until the current grader prompt is calibrated, but no proof entry records which grader prompt graded it, so the label cannot be computed per entry. Trigger recall depends on which skills sit beside the skill (SC-27); the example uses 12 neighbours, and adding or removing one can move recall across the 0.6 plateau without the content or cases hash changing. Recording writing-skills' version lets verdicts be compared across its own revisions.

Worth settling before skill-ledger/v1 entries exist.

## Done when
SC-44 (or a new requirement) adds the grader prompt hash and writing-skills version to proof entries and a neighbour-set hash to trigger entries. The checker's staleness warning (SC-8, SC-45) covers a changed neighbour set for trigger results. SC-49's label is defined per entry from the recorded grader hash. The design-docs check and markdownlint pass.
