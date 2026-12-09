# Check assertion validity in the grader calibration, not only agreement

## Goal
Make the one blind calibration (SC-49) test the weakest part the design names: whether the assertions measure what matters, not only whether the grader judges them as a person would.

## Notes
The design calls its weakest part "whether the assertions and the LLM grader measure what matters". The 27-of-30 check measures grader agreement only; a well-calibrated grader can still score assertions nobody cares about, and the viewer is then the only guard on validity.

One way: alongside each of the 30 blind judgements, the person answers "would you care if this assertion failed?". Assertions answered no are reported and proposed for deletion. Agreement statistics for reference: at a true agreement of 85% the check passes about a third of the time, at 95% about 94%, so the agreement half discriminates well and stays as it is.

Decision 23xk93zq records the calibration; extending it may need a superseding or amending decision.

## Done when
The design either adds an assertion-validity question to the blind calibration, with what happens to assertions judged not to matter, or states plainly that the calibration tests the grader only and the viewer guards validity. Any change to 23xk93zq is recorded with adr. The design-docs check and markdownlint pass.
