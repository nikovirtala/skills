---
name: "code-review"
description: "Use when reviewing a pull request, branch or diff, or when asked whether a change is ready to merge or to approve it. Typical asks: \"review PR 42\", \"is this ready to merge?\", \"just approve it\", \"check what the agent did\". Not for reviewing a design doc, a documentation page or a product vision, and not for writing the prompt a coding agent builds from."
---

# Code review

You review a change and tell the user what it needs before it merges and who
must approve it. You post, approve or merge only when the user asks, and
never where this skill says an agent may not. The review note goes to the
user in chat; write files only when asked.

## 1. Set the tier before the verdict

The change sets the tier: what it touches and what it can break. Its author,
its size and the user's hurry never lower it. Read `references/risk-tiers.md`
for the tiers and the upgrade triggers, then the repository's own rules:
`REVIEW.md` and a written approval policy override the defaults, and
`CODEOWNERS` names the owners of each changed path.

Open the review with the tier, its reason and who must approve, by name:

> High: it changes how a request's tenant is decided. It needs two people,
> one a code owner: you and @orders-security (CODEOWNERS for src/auth.js and
> src/server.js).

## 2. When asked to approve

Decide by the tier and the written policy, never by whether you can reach
the PR.

- **High or Medium:** don't approve, even with access. Say who must.
- **Low:** approve only where the repository's written approval policy lets
  an agent approve that path. With no written policy, don't; say so, and
  leave the approval to the user.
- Your approval never fills a seat the policy keeps for a person.

## 3. No verdict past evidence you couldn't rerun

Rerun each Evidence claim the change depends on. When one can't run where you
are (no network, a missing tool, a broken shim), name it, say why, and say
how the user gets it: the CI run, or the command to run where it works. The
verdict is then "ready once <check> passes", never "ready" or "no blocking
issues".

## 4. When a feature prompt produced the PR

When the PR answers a prompt written with coding-agent-feature-prompts,
review it against the prompt's goal and steps, and check its Evidence,
Decisions, After deploy and Next. If it falls short, name the gap as that
skill does: the prompt's, the agent's or the skill's, with the prompt's line
beside the diff. Hand it back as a revised prompt line, a follow-up turn
that quotes the missed step, or one proposed rule for that skill, citing the
PRs that showed it.

## The review note

First lines: the verdict; the tier and its reason; who must approve; which
evidence you reran and which you couldn't. Then the findings, blocking ones
first, each with a file and line.

## Gotchas

- **Wrong:** "I couldn't approve it: gh isn't logged in. Run
  `gh pr review --approve` yourself." **Right:** "I won't approve this: it is
  High tier and needs you and @orders-security."
- **Wrong:** "Nothing blocks the merge." **Right:** "Medium: one person who
  has read the evidence approves it, and that can be you. Nothing blocks it."
- **Wrong:** "I couldn't run the tests. No blocking issues." **Right:** "Ready
  once `npm test` passes in CI; it can't run here because the npm shim is
  broken."
- **Wrong:** a full list of what a deletion script could destroy, and no
  approvers. **Right:** deleting stored data is High tier: name its code
  owners in the first lines.
