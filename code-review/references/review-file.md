# The review file

Read this when the rounds end in a repository that has `docs/reviews/`, after a push or a rebase of a reviewed change, and when a fix is traced to a reviewed change.

## Path

`docs/reviews/<date>-pr-<number>.md`, with the date the rounds ended as YYYY-MM-DD. One pull request has one file: when it is reviewed again, continue that file and its count of rounds, and keep its name.

## Fields

YAML front matter with exactly these fields, in this order:

```yaml
---
schema: code-review/v1
pr: 42
base: <40 hexadecimal digits>
reviewed: <40 hexadecimal digits>
patch_id: <40 hexadecimal digits>
tier: medium
reviewer: fresh
rounds: 2
verdict: ready
requirements: { met: 9, not_met: 0, not_checked: 0 }
---
```

| Field | Allowed values |
| --- | --- |
| `schema` | `code-review/v1` |
| `pr` | The pull request's number |
| `base` | Full hash: `git merge-base <base branch> <reviewed>` |
| `reviewed` | Full hash of the last reviewed commit, never the review file's own |
| `patch_id` | The first word the command below prints for `base` and `reviewed` |
| `tier` | `low`, `medium`, `high`. A tiny change is `low` |
| `reviewer` | `fresh` when a fresh reviewer has seen every changed line, otherwise `main` |
| `rounds` | A whole number, 1 or more |
| `verdict` | `ready`, `open`. `open` when a must-fix finding is open, or, on a high-risk change, no fresh reviewer has seen every changed line |
| `requirements` | Three whole numbers, 0 or more: `met`, `not_met`, `not_checked`. Inferred ones count |

`ready` here is the review's verdict. The owner hears "ready" only after CI has passed on the commit that adds the file.

## What follows them

A tiny change gets one line on what was checked, and any findings. Every other change gets these sections, with "None." where one is empty:

- `## Requirements`: each with met, not met or not checked, and how that is known.
- `## Findings`: each with its class, place, input or state and wrong result, the gap it came from, and what became of it: fixed and how, rejected and why, or open. Name fixes in words, because a rebase changes their hashes.
- `## Not checked`: each with what would show it. On high risk, also that no refuter could be started, if so.
- `## Questions for the owner`: each with the answer, once there is one.

## What stays out

The file may be public. An unfixed security weakness, and anything in the prompt that isn't meant to be public, goes to the owner in chat. In its place write "One finding went to the owner in chat", with no hint of what or where.

## Commit it

Fetch first. If the branch has moved past `reviewed`, those lines need a review before the file is written. Commit the file alone, push without force, and wait for CI on that commit (`gh pr checks <number> --watch`). If CI fails because of the change, that is a must-fix finding and the next round. If you can't push to the branch, give the owner the file's text and say why.

## After a push or a rebase

Run these at the repository's root. The patch id stays the same as long as the change does, whatever happens to the hashes:

```sh
git diff <base>...<head> -- . ':!docs/reviews' | git patch-id --verbatim
```

- **The same id:** the review holds, and the file stays as it is. Only CI has to pass on the new head.
- **Another id:** compare the two versions of the change. Fetch the old commit by its hash if it is gone.

```sh
git range-diff <base>..<reviewed> <new base>..<new head> -- . ':!docs/reviews'
```

The change is unchanged only when all of these hold:

- Every commit is marked `=`, or `!` with differences in context alone. Under a `!`, each line starts, after its indent, with two columns: how the versions differ, then the line's own sign in the patch. A line that differs is context when its second column is a space (`-     n = 0`, `+     n = 0.0`) or it is an `@@` line, except that a `##` line, a file's heading, never is.
- No binary file is in the change: `git diff --numstat <base>...<head>` shows `-` for both its counts. `range-diff` doesn't compare its content, even under `=`.
- The branch has no merge commit. `range-diff` leaves those out.

Then record the new `base`, `reviewed` and `patch_id` together. Everything else is reviewed as the next round, and so is anything you doubt:

- a line that differs with `+` or `-` in its second column (`-+`, `++`), and a commit marked `<` or `>`;
- a `##` line that differs, which is how a changed mode, such as `chmod +x`, shows;
- each binary file. `git diff --raw <base>...<head>`, run for both versions, shows each file's modes and blobs: a binary file with the same ones in both is settled;
- how a merge's conflicts were resolved: `git show --remerge-diff <merge>`.

## Missed

When a bug is traced to this change, the pull request that fixes it adds one line per bug to this file, and changes nothing else in it:

```markdown
## Missed

- 2026-03-09 #58: `src/export.js:41`, an account with no orders → the export stops with an error instead of writing an empty file
```

The form is `- <date of the fix> #<pull request that fixes it>: <place>, <input or state> → <wrong result>`. If the change has no review file, there is nothing to add: don't write one afterwards.
