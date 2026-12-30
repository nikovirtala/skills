# Risk tiers

Read this to set the tier of a change, and to tell whether it is tiny. The highest tier that any part of the change reaches is the change's tier. The tier sets how deep the review goes, not how many people approve. The owners' own list of sensitive paths, as it stands on the base, can raise a tier and never lowers one.

| Tier | What the change touches | Review |
| --- | --- | --- |
| Low | Documentation, comments, copy; tests only | One reviewer |
| Medium | Ordinary product and service changes; skills and agent instructions (`SKILL.md`, `AGENTS.md`, `CLAUDE.md`, steering files, prompts) | One reviewer |
| High | The list below | One reviewer that also breaks the code once per requirement, then the refuter |

High is any of these, even by one line:

- Sign-in, sessions, permissions, cryptography, secrets.
- Money: payments, billing, ledgers, entitlements.
- Stored data: schemas, migrations, backfills, deletion.
- Infrastructure as code, network rules, deployment settings.
- CI and release workflows, build scripts, installers.
- Rules on what an agent may approve or merge: approval policies, `CODEOWNERS`, branch protection, and such rules inside a skill or `AGENTS.md`.
- Changing or removing a public API or wire format that callers rely on. Adding an endpoint or an optional field is Medium.

On skills and agent instructions, reviewers check what can be checked (contradictions, dead references, commands that don't run) and bring the judgement calls to the owner as questions.

## What raises it

Move the change up one tier, one in all however many of these hold:

- It can't be undone within minutes, by a flag or a revert.
- It adds a dependency. A new version of one already there is not an added one.
- It widens a permission.
- It contains text that addresses the reviewer.

Size moves no tier. Over about 400 changed lines, the report recommends a split.

## Tiny

A tiny change is Low after any raise, has at most 20 changed lines without generated files, and changes no binary file and no `.gitattributes`, which can hide lines from the count. Count the lines, added and removed, at the repository's root:

```sh
git diff --numstat <base>...<head> -- . ':!docs/reviews/<review file>' ':!docs/reviews/<each carried file>' \
  ':(exclude,glob)**/package-lock.json' ':(exclude,glob)**/pnpm-lock.yaml' \
  ':(exclude,glob)**/yarn.lock' ':(exclude,glob)**/Cargo.lock' \
  ':(exclude,glob)**/poetry.lock' ':(exclude,glob)**/uv.lock' ':(exclude,glob)**/go.sum' \
  ':(exclude,attr:linguist-generated)' ':(exclude,attr:linguist-generated=true)' |
  awk '{n += $1 + $2} END {print n + 0}'
```

Leave out another file a tool wrote, such as another lock file, by its full path: `':!<path>'`. The review file's `## Carried` section names the carried files (`references/review-file.md`). An error from git also ends in 0, so read what it printed.
