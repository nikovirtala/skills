# Keep each review as a file, written by the main agent and kept after an early merge

## Context
Reviews of ark and kiro-remote pull requests on 28 to 30 December 2026 left no file. The leading agents started each reviewer with "write no review file", and the reviewer pushes nothing, so nobody wrote it; the owner sometimes merged on green CI before a review ended. Decision vvtqcpdf requires the file on the branch when the rounds end but doesn't say who writes it, and its alternative "a commit after the merge" leaves no answer for a pull request merged first. The owner wants no separate pull requests for records.

## Decision
Every review of the owner's own pull request, or their agents', is committed to its branch when the rounds end, as docs/reviews/<date>-pr-<number>.md, with fields a program can read, as vvtqcpdf decided, tiny changes included, in repositories that have the folder. The main agent writes the file, whoever reviewed, from the reviewer's report; an instruction to the reviewer to write no file doesn't change that. Where the folder exists, a change is not called ready until the file is committed on the branch, and the report names the commit. When the pull request is merged or closed before that, the main agent pushes the file alone to a branch review-file/pr-<number> cut from the default branch and tells the owner. Every later review in the repository adds the waiting files to its own review-file commit. No pull request is opened for a file. The alternatives were a pull request for each late file, a commit to the default branch after the merge, a comment on the merged pull request, and no answer, which loses the report.

## Scope
The code-review skill, and docs/reviews/ and review-file/* branches in the repositories that have the folder.

## Consequences
A pull request merged before its review ended still leaves a file, on a branch until the next review carries it. If no review follows, the file stays on the branch and the folder's README says so. A later review's commit holds files of other pull requests, dated by their own names. The reports of the 28 to 30 December reviews are lost and are not recovered. A repository that never runs another review keeps the file only on its branch.
