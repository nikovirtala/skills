# Build writing-skills from the design

## Goal
Build writing-skills, the evidence-first skill-creator in docs/design/writing-skills.md: a skill at the repository root that takes a user from "I want a skill for X" to a skill shown to beat the same agent without it, with the evidence in the skill's evals/ledger.jsonl. It forks Anthropic's skill-creator and rebuilds it as six stages with Node scripts for the checker, the verdict step and ledger, and the trigger eval.

## Notes
One pull request, built commit by commit: settle the eight design issues, answer Q-3 with a claude plugin eval spike, port skill-creator, then the checker, the verdict step and ledger, the trigger eval, and SKILL.md with its references and evals. The owner chose one PR, so there is no plan or board for this work. Live model runs stay under US$25 at list price.

## Done when
writing-skills/ exists with SKILL.md, references, agents, scripts (check-skill.mjs, aggregate-benchmark.mjs, trigger-eval.mjs, improve-description.mjs, package-skill.mjs, eval-viewer/generate-review.mjs), each script with --help and a .test.mjs. The checker reports 0 errors on writing-skills; check-design.mjs --refs writing-skills tests finds a test for every MUST; node --test, markdownlint, adr verify and issues verify pass; plugins.json, the marketplace and the README list writing-skills as standalone. The eight design issues are closed.
