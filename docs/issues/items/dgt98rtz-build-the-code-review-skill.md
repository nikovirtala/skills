# Build the code-review skill

## Goal
Add a code-review skill to the product-development plugin that reviews any PR or diff and, when a coding-agent-feature-prompts prompt produced the PR, reviews it against that prompt and hands a shortfall back to that skill's gap types. Built and proved with writing-skills.

## Notes
Scope decided with Niko on 2026-12-10, in code-review/evals/scope.json:

- Reviews any PR or diff; for a PR from a feature prompt, the prompt is the intent and the PR's Evidence, Decisions, After deploy and Next are checked against it. The author side (review-ready-change) is left for a later change.
- Capability skill, model-invoked. General-purpose: no target models or clients.
- Reads with gh and git, checks out the branch and reruns the commands its Evidence claims; the review note goes to the user. It posts, approves or merges only when asked.
- Ships in product-development, named code-review.

Source material: Niko's research note "Exceptional Code Review in the Age of Autonomous Agents" (7 Dec 2026) with its REVIEW.md template, risk tiers and review lenses. Only what a baseline run shows an agent gets wrong goes into the skill.

## Done when
- code-review/evals/ledger.jsonl holds a proof of 5 or more cases x 3 runs per configuration against no skill, and its verdict was reported to Niko.
- The ledger holds a trigger eval with product-development's other skills as neighbours; below 0.6 recall Niko has picked a routing option.
- check-skill.mjs reports 0 errors on code-review.
- plugins.json lists code-review in product-development with "review this PR" among its keywords; the README lists it; node --test passes.
- Sections 8 and 9 of coding-agent-feature-prompts point to code-review, and Niko accepted that diff.
