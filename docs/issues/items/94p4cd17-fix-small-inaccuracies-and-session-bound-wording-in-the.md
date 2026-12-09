# Fix small inaccuracies and session-bound wording in the writing-skills design

## Goal
Correct the few numbers and phrases in docs/design/writing-skills.md that are slightly wrong or only make sense inside the session that wrote them.

## Notes
- Header: "drafted by Claude for @Niko Virtala" puts a person's name in repository text; describe the revision history without names.
- Context and scope: "the newest revision available here (synced to this workspace, ahead of GitHub)" means nothing to a reader of the repository; name the revision or commit.
- First worked example: the pooled scores 57/66 and 46/66 differ by +0.17, not +0.18.
- Second worked example: recall 0.40 is over all positive queries, not "about 40% of indirect requests".
- Open questions: "None are open" while Q-3 still shapes the run path and trigger-eval.mjs; keep a one-line pointer to the plan gate.

## Done when
Each of the five points is fixed in docs/design/writing-skills.md. The design-docs check and markdownlint pass.
