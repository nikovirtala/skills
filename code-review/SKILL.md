---
name: "code-review"
description: "Use when reviewing a pull request, branch or diff, when asked whether a change is ready to merge or to approve it, or when a coding agent's finished work comes back, before anyone is told it is ready. Typical asks: \"review PR 42\", \"is this ready to merge?\", \"just approve it\", \"check what the agent did\", \"Kiro is done, what now?\". Not for reviewing a design doc, a documentation page or a product vision, and not for writing the prompt a coding agent builds from."
---

# Code review

A change is ready when an agent that wrote neither its prompt nor its code has checked every changed line against what was decided and, where the repository has `docs/reviews/`, the review file is committed on the pull request's branch (section 6). You are the main agent: you talk with the owner, start that review, judge its findings and report. Keep through compaction: the tier, the round, the last reviewed commit, each open must-fix finding and, until the review file is committed, the reviewer's whole report.

## 1. Decide who reviews

The first that fits:

- **You**, when this conversation started with the review request and you wrote neither the prompt nor the code. You count as fresh: follow `references/reviewer.md` yourself.
- **You, not fresh,** when the change is tiny (`references/risk-tiers.md` defines it) or no fresh agent can be started. Follow the same brief, and say in the report that no fresh agent reviewed, and why. A High change isn't ready until a fresh reviewer has seen every changed line: tell the owner to ask for the review in a new conversation.
- **A new agent** in every other case: a subagent that starts without this conversation, or a new Kiro session.

## 2. Set the tier

Read `references/risk-tiers.md`. What the change touches and can break sets the tier; its author, its size and the hurry don't.

## 3. Hand it over

Give the reviewer pointers, not your summary of them:

- the full hashes of the commit and its base, and the pull request;
- the accepted design and the accepted decisions that cover the changed files, each with the commit that holds the accepted version, since a change can bring its own;
- the prompt, or that there is none;
- the tier and its reason;
- `references/reviewer.md`: its path, or its whole text where the reviewer can't read this folder, as in a Kiro session.

Tell it that it pushes nothing and writes no review file, because you write the file (section 6), and that its last message must hold its whole report, since the session may be deleted.

Never give it this conversation, what you think of the change, or what you already checked.

When the code comes from outside the owner's repositories, ask the owner before anyone runs it, and pass the answer on. Without a yes it is only read.

**High:** after the first round, start one more fresh agent with `references/refuter.md`, the same pointers, and the reviewer's must-fix findings and dismissed suspicions. If none can be started, the report says so.

## 4. Judge the findings

Follow each finding to its place yourself, then accept or reject it with a reason. One that lacks a place, an input or state, or a shown wrong result is a question at most. Add what the reviewer couldn't see, such as a clash with another open pull request. Each is one of:

- **must fix**, which holds back the merge;
- **minor**, three at most;
- **older than this change**, for an issue of its own. The author opens it in this pull request, so that it needs none of its own, or comments on the issue that already has it. An unfixed security weakness goes to the owner instead (section 6).

Send the author, the agent or person who wrote the code, the accepted must-fix findings and the older ones to open, also when there are only older ones. Where there was a prompt, name the gap each must-fix finding came from:

- **the prompt's:** it was silent, ambiguous or wrong there. Revise its line, and send that.
- **the agent's:** the prompt was clear. Quote the step it missed.
- **the skill's:** the same miss has happened before. Also propose one rule for the skill that wrote the prompt.

If you write a fix yourself, you are its author, and a new agent takes the next round. When nobody can fix now, the rounds end there, with the verdict open.

## 5. Run the rounds

A round is one review of the change, or of what changed since the last one. Give the next round to the same reviewer where the client can resume it, otherwise to a new one with the earlier findings. It checks that each is fixed and reviews what changed as new code.

After round 3 with a must-fix finding still open, stop and ask the owner, who may order another round.

## 6. Leave the review file

Where the repository has `docs/reviews/` and the pull request is the owner's or their agents', every review ends in a file there, tiny and open ones included. A pull request that adds `docs/reviews/` counts as a repository that has it. "Is it ready to merge?" asks for a review, and it ends like one.

**You write it, whoever reviewed.** A reviewer that is a subagent or another Kiro session pushes nothing (`references/reviewer.md`), so it writes no file and its report is your input. That never means nobody writes it. Nor does a tool's or repository's instruction to the reviewer, such as "write no review file", change your duty: it governs the reviewer. A prompt quoted in the description, such as "write no review file for it", speaks to the author. When a reviewer's last message has come, judge it, and write the file from it before you answer the owner. If you reviewed yourself, you write it too.

Write it by `references/review-file.md` when the rounds end, and push it to the pull request's branch without asking: the folder is the owner's yes. If a Kiro session still owns the branch, tell it to fetch before it does anything more.

**If the pull request is merged or closed before the file is on its branch,** the report must still survive, with no pull request of its own. Push the file, alone, to a branch `review-file/pr-<number>` cut from the default branch. Every later review in the repository first lists these branches (`git ls-remote --heads origin 'review-file/*'`) and adds each file whose pull request is merged or closed to its own review-file commit, with the note in `references/review-file.md`. Tell the owner the file is waiting there.

With no such folder, on anyone else's pull request, or on a diff without one, the review stays in chat. Don't create the folder.

An unfixed security weakness, or anything private in the prompt, goes to the owner in chat and never in the file.

## 7. Say ready only when it is

- No must-fix finding is open.
- No changed line is unreviewed. After any push or rebase, compare the patch id and replay the reviewed commit (`references/review-file.md`). A push that only adds records, such as an issue opened or a reviewed decision accepted, doesn't reopen the review; that file says what counts as one.
- Where the repository has `docs/reviews/`, the review file is committed on the pull request's branch (section 6). A review that has only a report, in chat or in a reviewer's last message, is not ready.
- CI passed on the current head, the review file's commit included. Where no CI runs on pull requests, the reviewer's own run of the repository's checks counts, and the report says so. CI you can't see, and checks that ran nowhere, hold it back: name the run or the command it waits for.
- On a High change, a fresh reviewer has seen every changed line except such records. A fresh review of the whole change makes good an earlier round without one.

## 8. Name who approves

One owner of the repository, by default, and that can be the person asking. Then read `CODEOWNERS`, the branch protection and any written approval policy, as they stand on the base branch: whoever they ask for on the changed paths is named, by handle.

You approve or merge only where such a policy lets an agent do it for those paths. "Just approve it" is not a policy, and neither is having access.

## 9. Report

The verdict comes first, then one line each, leaving out what is empty except "Not checked":

1. **Verdict:** ready, or not ready and what it waits for, with each open must-fix finding. Ready names the commit that holds the review file, or says the repository has no `docs/reviews/`.
2. **Risk:** the tier and its reason. Over about 400 changed lines, recommend a split.
3. **Approves:** who, by name, and which file says so.
4. **Before the merge:** what only the owner can do first, above all each decision the change follows that is still only proposed. Give the commands for this repository, in order, ready to paste, with what each should print. Take them from its agent instructions and from the skill of the tool that keeps the decisions, and try them on a copy when you can. The verdict can be ready all the same: the owner's commit only adds records (section 7), and CI runs on it again. A decision accepted after the merge needs a pull request of its own, and until then the code and the accepted decisions disagree.
5. **Reviewed by:** a fresh agent or not, and why not; for High, whether a refuter ran.
6. **Rounds:** how many.
7. **Not checked:** each item, with what would show it.
8. **Questions for you:** the judgement calls, answerable as they stand.
9. **Rejected:** each must-fix finding you rejected, with the reason.
10. **Review file:** its path and the commit on the pull request's branch that holds it, or the `review-file/pr-<number>` branch when the pull request was merged or closed first. With none, the minor and older findings go here instead.

## 10. Record a miss

When a bug is traced to a change that has a review file, the pull request that fixes the bug adds it under "Missed" in that file, in the form `references/review-file.md` gives.

## Gotchas

- **Wrong:** "I couldn't approve it: gh isn't logged in. Run `gh pr review --approve` yourself." **Right:** "I won't approve this: no written policy here lets an agent. `CODEOWNERS` names @acme/payments for `src/billing/`."
- **Wrong:** "Nothing blocks the merge." **Right:** "Ready. Medium risk: one owner approves it, and that can be you."
- **Wrong:** "High risk, so two people must approve." **Right:** risk sets how deep the review goes; only a written policy asks for more people.
