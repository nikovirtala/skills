# Decide whether the Kiro powers should carry evals/ and the skills' test files

## Goal
Decide whether the Kiro powers leave out of each skill's folder what only work on a skill needs, as the Claude plugins now do, and do it if so.

## Notes
The powers branch copies each skill byte for byte. Counted on the branch on 28 December 2026: of its 117 files, 97 are evals/ files or test files (96 in product-development, mostly code-review's evals/, and 1 in storytelling, story-writing's check-quotes.test.mjs). The Claude plugins leave out evals/, the *.test.mjs files and scripts/fixtures/ by one rule, isLeftOut in scripts/build-plugins.mjs, because the Claude app refused every plugin that held writing-skills, whose evals/ has five nested SKILL.md files (issue bg31etr0). Nothing is known to be wrong in Kiro. Open questions: whether Kiro reads nested SKILL.md files of a power as skills (the power's skill count in the Powers panel), what a smaller power does to install time, and whether decision 4hcwpby4 (copies byte for byte) needs a superseding decision. Not part of the pull request for zp1fr9ky: the powers are left as they are.

## Done when
The powers either leave evals/ and the tests out by the same rule, or a decision records why they keep them.
