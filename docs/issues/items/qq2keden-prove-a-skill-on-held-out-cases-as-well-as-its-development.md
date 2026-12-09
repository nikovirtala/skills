# Prove a skill on held-out cases as well as its development cases

## Goal
Make a proof show that a skill generalises, not only that it fixes the failures it was written against. Add held-out cases to the proof tier, or label a verdict reached on development cases alone.

## Notes
In docs/design/writing-skills.md, Find the gap turns every baseline failure on the 5 cases into an assertion, Write the delta answers exactly those failures, and Prove it reruns the same cases. SC-21 freezes assertions and takes fresh runs, which answers BiPA's run-selection bias, but not case overfitting: uplift on the cases the content was written against is close to true by construction. Route it already holds out data (a 60/40 split and fresh queries, SC-29); Prove it has no equivalent.

One way: at least 2 held-out cases per proof, written by a subagent that sees evals/scope.json and the user's wording but never the body, with guard assertions written before any run (SC-39). The verdict rule then applies to all cases, and the report shows the held-out cases' results apart. Cost: about 12 more runs per proof.

## Done when
The design says how a proof includes cases written without sight of the body, or that a verdict on development cases alone is labelled so, with a requirement for it. A worked example shows the held-out cases in the report. The design-docs check and markdownlint pass.
