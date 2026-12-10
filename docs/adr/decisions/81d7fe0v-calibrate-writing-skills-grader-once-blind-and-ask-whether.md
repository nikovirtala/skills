# Calibrate writing-skills' grader once, blind, and ask whether each assertion matters

## Context
Decision 23xk93zq calibrates writing-skills' grader once, on the first real proof: a person judges 30 randomly drawn graded assertion results blind, and 27 agreements pass. The writing-skills design names its weakest part as whether the assertions and the LLM grader measure what matters (docs/design/writing-skills.md). The agreement check tests the grader only: a well-calibrated grader can still score assertions nobody cares about, and the viewer is then the only guard on validity (issue zxb0khty). The agreement half discriminates well (at a true agreement of 85% it passes about a third of the time, at 95% about 94%), so it stays. The options were to add a validity question to the same 30 judgements, or to state that the calibration tests the grader only and leave validity to the viewer; the first costs a few seconds per judgement and no model runs.

## Decision
The grader is calibrated once, on the first real proof, as 23xk93zq says: the user judges 30 randomly drawn graded assertion results without seeing the grader's answers, and 27 agreements pass; fewer move those assertions into scripts or tighten the grader prompt, and the check repeats. Beside each of the 30 judgements the user also answers "would you care if this assertion failed?". writing-skills reports every assertion answered no and proposes deleting it, as a diff the user accepts. The result, agreements and validity answers alike, goes into writing-skills' own ledger with the grader prompt's hash, and until a calibration passes for the grader hash a proof entry records, its uplift shown is labelled uncalibrated (design requirements SC-49, SC-58 and SC-59).

## Scope
writing-skills' agents/grader.md, its calibration procedure in references/proving.md, its own evals/ledger.jsonl, the verdict step's calibration entries and its verdict labels.

## Consequences
The one calibration now tests both halves of the weakest part: whether the grader judges as a person would, and whether the assertions are worth judging. It still costs about 30 minutes of the user's time and no model runs. Deleting an assertion changes the cases hash, so the next proof starts a new attempt count. It checks one skill's assertions at one moment, and a change to the grader prompt calls for a new calibration.
