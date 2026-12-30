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

## Carried after a merge or a close

A file that waited on `review-file/pr-<number>` (`SKILL.md`, section 6) is added by `git checkout origin/review-file/pr-<number> -- docs/reviews/<its name>`, in the same commit as this review's file, once its pull request is merged or closed. Its fields stay as they were, and one line goes under its title: "Written after the merge, carried by #N.", with N the number of the pull request that carries it. If its name is already in `docs/reviews/`, leave it.

Name each carried file in a `## Carried` section of this review's file, one path per line. Every command below and the tiny-change count in `risk-tiers.md` then also leave out each of those paths (`':!docs/reviews/<carried file>'`), because they are other pull requests' files and not part of this change. A path counts only while the file is byte-identical to its branch (`git diff origin/review-file/pr-<number> <head> -- docs/reviews/<its name>` prints nothing) and added by this review's commit; any other file in the folder is reviewed like the rest of the change.

## What stays out

The file may be public. An unfixed security weakness, and anything in the prompt that isn't meant to be public, goes to the owner in chat. In its place write "One finding went to the owner in chat", with no hint of what or where.

## Commit it

Fetch first. If the branch has moved past `reviewed`, those lines need a review before the file is written, unless they are only added records ("After a push or a rebase"). Commit the file alone (carried files may go in the same commit), push without force, and wait for CI on that commit (`gh pr checks <number> --watch`). If CI fails because of the change, that is a must-fix finding and the next round. If you can't push to the branch, give the owner the file's text and say why.

## After a push or a rebase

Run both checks at the repository's root. First the patch id of the change as it stands, which leaves out this review file and the carried files it names, and nothing else:

```sh
git diff --full-index <base>...<head> -- . ':!docs/reviews/<this file>' ':!docs/reviews/<each carried file>' | git patch-id --verbatim
```

It doesn't see a line that moved to another place with the same lines around it. So replay the reviewed commit on the new base, which must give the new head:

```sh
tree=$(git merge-tree --write-tree --merge-base=<base> <new base> <reviewed>) &&
  git diff "$tree" <new head> -- . ':!docs/reviews/<this file>' ':!docs/reviews/<each carried file>' ||
  echo "the replay failed"
```

- **The same id, and the replay prints nothing:** the review holds, and the file stays as it is. Only CI has to pass on the new head.
- **Only records were added:** the review holds, and the file stays as it is. All of this has to be true:
  - `git diff --name-status "$tree" <new head> -- . ':!docs/reviews/<this file>' ':!docs/reviews/<each carried file>'` shows only `A`, except for an index that the tool generates. A changed or deleted record can take back an acceptance or a close, and the tools' `verify` doesn't notice.
  - Each added file was written by the repository's issue or decision tool, and is one of: an issue opened, started, commented on, labelled or linked; an issue closed whose "Done when" this review found met; a decision accepted whose text this review has read, with what the tool writes beside it, such as the older decision marked as superseded or its scope.
  - The tools' `verify` gives no error.
- **Anything else,** a failed replay included, which is how a conflict shows: what differs is reviewed as the next round, however small it looks. Then record the new `base`, `reviewed` and `patch_id` together.

Give the reviewer these, and fetch the old commit by its hash if it is gone:

- what the replay printed;
- `git range-diff <base>..<reviewed> <new base>..<new head> -- . ':!docs/reviews/<this file>' ':!docs/reviews/<each carried file>'`;
- `git diff --raw <base>...<head>` of both versions, for the binary files, modes and renames that `range-diff` can hide;
- `git show --remerge-diff <merge>`, for how a merge's conflicts were resolved.

## Missed

When a bug is traced to this change, the pull request that fixes it adds one line per bug to this file, and changes nothing else in it:

```markdown
## Missed

- 2026-03-09 #58: `src/export.js:41`, an account with no orders → the export stops with an error instead of writing an empty file
```

The form is `- <date of the fix> #<pull request that fixes it>: <place>, <input or state> → <wrong result>`. If the change has no review file, there is nothing to add: don't write one afterwards.
