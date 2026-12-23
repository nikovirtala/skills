# Keep each review as a file in the repository

## Context
The draft code-review skill keeps the review in chat, so what reviews catch and miss is lost. A system that makes decisions publishes its data. A pull request comment can wake a linked Kiro session and isn't found with the code. If some reviews left no file, a missing one could mean either a small change or no review at all.

## Decision
Every review of the owner's own pull request, or their agents', is committed to its branch when the rounds end, as docs/reviews/<date>-pr-<number>.md, with fields a program can read. That includes tiny changes, whose file is the fields, one line on what was checked and any findings. The file identifies the reviewed change by its base commit and patch id, so a rebase merge doesn't orphan it. A repository opts in by having the folder. In a repository without it, on other people's pull requests and on a diff without a pull request, the review stays in chat. Unfixed security weaknesses and private prompt text stay out. The alternatives were one pull request comment, chat only, no file for tiny changes, one file for each round, and a commit after the merge. The files become a review record kind in ark later, like the planned one for prompts.

## Scope
The code-review skill, and docs/reviews/ in the repositories that have it.

## Consequences
In a repository that has opted in, a pull request of the owner's without a file was not reviewed. Misses can be counted: the pull request that fixes a bug a review let through adds it to that review's file. Every reviewed pull request gains one commit and one more CI run, small fixes included.
