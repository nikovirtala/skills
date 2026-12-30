# Reviews

One file for each reviewed pull request of the owner's or their agents', written by the [code-review](https://github.com/nikovirtala/skills/blob/main/code-review/SKILL.md) skill and committed to the pull request's branch when the review ends. It says what the change was checked against, what was found and what became of it, what was not checked, and which bugs the review missed.

A pull request merged after this folder was added that has no file here was not reviewed, unless its file waits on a `review-file/pr-<number>` branch and comes with the next review's commit. Small changes get a file too, a short one.

The name is `<date>-pr-<number>.md`. The fields, their allowed values and the form of "Missed" are in [the review file's format](https://github.com/nikovirtala/skills/blob/main/code-review/references/review-file.md).

Unfixed security weaknesses and private prompt text are never written here.
