# Calibrate writing-skills' grader against a person once, blind

## Context
writing-skills' verdicts rest on an LLM grader judging assertions that the same agent wrote, the design's named weakest part (design question Q-9). Verdicts are not checked for noise either (Q-4), so this is the only test that uplift shown means anything.

## Decision
The grader is calibrated once, on the first real proof: the user judges 30 randomly drawn graded assertion results without seeing the grader's answers. 27 agreements pass; fewer move those assertions into scripts or tighten the grader prompt, and the check repeats. The result goes into writing-skills' own ledger with the grader prompt's hash, and until a calibration passes, or after the prompt changes, every uplift shown is labelled uncalibrated (design requirement SC-49).

## Scope
writing-skills' agents/grader.md, its own evals/ledger.jsonl and its verdict labels.

## Consequences
It costs about 30 minutes of the user's time and no extra model runs. It checks one skill's assertions at one moment, and a change to the grader prompt calls for a new calibration.
