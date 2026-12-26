---
name: "design-docs"
description: "Use when writing, reviewing or revising a design doc: a problem whose solution is not obvious, written down with its trade-offs, requirements, worked examples, alternatives and open questions before it is built. Typical asks: \"write a design doc\", \"design this\", \"review this design\", \"does this follow our design doc guideline\", \"walk me through the open questions\"."
---

# Design docs

A design doc says how a problem whose solution is not obvious will be solved, and why this way rather than the alternatives. It is not a vision, a requirements list, an implementation manual or a plan. Your job is to write a design that makes its trade-offs visible, turns every open question into a decision someone owns, and stays true to what gets built; or to review one against that standard. The design is the deliverable. You do not build it.

## 1. Match the work to the request

- **Write a design:** sections 2 to 6, then have a reviewer that didn't write it review the draft with section 7 ("Who reviews"), fixes included, before handing it over.
- **Review a design:** section 7. Judge the trade-offs, the gaps and the risks; leave the wording to the author.
- **Walk through the open questions:** section 5, step 6, one question at a time.
- **Revise after review,** or after the owner's answer: change what was asked for, keep requirement and question ids stable, and withdraw rather than reuse an id. Then have the change read (section 7, "What changed after a review").

## 2. Decide whether a design doc is needed

A design doc earns its cost only when the problem or the solution is unclear or contested. If it would only say "this is how we will build it", say so and recommend writing the code instead. A change with real trade-offs but a small surface gets a **mini design** of one to three pages: context, goals and non-goals, design, requirements and alternatives.

## 3. Principles

1. **Trade-offs are the content.** The design shows why this solution fits the goals better than the others. A design without real alternatives, including doing nothing, has not done its job.
2. **Non-goals are real choices.** A non-goal could reasonably have been a goal and is deliberately excluded, never a negated goal such as "it should not lose data".
3. **Decisions leave the doc.** Every open question ends as an architecture decision record, or is dropped with a reason. Decisions buried in prose and comment threads get lost and argued again.
4. **Requirements are marked.** Statements that constrain the implementation use MUST, SHOULD and MAY (RFC 2119) and carry an id, so people, agents and tests can point at them.
5. **Show, with worked examples.** A concrete trace with an exact expected result pins down what prose leaves vague, and doubles as a test.
6. **Prove it cheaply.** A spike, an estimate or a hand-worked example beats a page of reasoning.
7. **Living until built, archival after.** The doc is updated while the system is built and frozen once it describes what exists. Later changes are new designs that update or obsolete it, never silent edits.
8. **Humans decide; agents keep the books.** Agents draft, review, check and facilitate. Accepting a design and answering its questions stay with people.

## 4. The structure

Ten sections, in this order: context first, then the approach, then the detail. Each must answer its question in plain words; a section that cannot means the design is not ready.

| # | Section | Question it must answer | Length |
| --- | --- | --- | --- |
| 1 | Context and scope | What exists today, and what exactly are we building? Sources listed here. | ½ page |
| 2 | Why a design doc | What is ambiguous or contested enough to need one? | 1 paragraph |
| 3 | Goals and non-goals | What must this achieve, and what are we deliberately not doing? | 3–7 bullets each |
| 4 | Overview | What is the approach, in a few paragraphs, before any detail? Name the weakest part here. | ½ page |
| 5 | Detailed design | How does it work, and what trade-off did each choice make? | Most of the doc |
| 6 | Requirements | What MUST, SHOULD or MAY the implementation do? | One line each, with ids |
| 7 | Worked examples | What exactly happens for a concrete input? | ¼ page each |
| 8 | Alternatives considered | What else would reasonably work, and why not? Doing nothing is one. | ½–1 page |
| 9 | Cross-cutting concerns | How does this affect security, privacy, observability and agent use? | ½ page |
| 10 | Open questions | What is still undecided, and who decides it? | One line each, with ids |

Aim for ten pages or fewer; a design that needs more is usually several designs. A design does not contain full schemas or API definitions (sketch the part that carries a trade-off and link the rest), implementation code except a genuinely new algorithm, project plans or dates (those come from the `plan-work` skill), or decisions once made (they live in ADRs and are linked).

**Ids.** Requirements get a short project prefix and a number (`PL-3`, `MTM-12`); open questions get `Q-<n>`. An id is never reused: a requirement that no longer holds stays in the table as "Withdrawn", with the reason.

**Title.** The heading starts with "Design document: ", then names the thing, not the activity: "Design document: Event-sourced issue tracker in git", not "Design document: Issue tracking improvements".

## 5. Working method: from question to decisions

The writing order is not the reading order. Write from the problem outwards, and let open questions drive the work.

1. **Frame.** Write "Why a design doc" and the goals and non-goals first. If you cannot say what is ambiguous, stop and recommend writing the code.
2. **Research.** Read the code, the accepted ADRs (`adr list` or `adr_search` where the repository uses adr), existing designs, and prior art. Look up current facts about the tools involved on the day. Keep the sources and list them under Context and scope.
3. **Sketch the alternatives.** Two or three realistic options and their trade-offs, before the detailed design. Choosing between written options is more honest than defending one you already like.
4. **Draft the design.** Detailed design, requirements and worked examples next. Write the overview last, once you know what it summarises.
5. **List what is open.** Every question you cannot answer yet goes under Open questions with an id and a recommendation. A guess written as a fact is worse than an open question.
6. **Walk through the questions.** One at a time: context, options, a recommendation, then a decision from the person who owns it. Record each decision as an ADR (propose it with the repository's adr tool) and update the sections it affects before moving on. You facilitate; a person decides.
7. **Hand over to planning.** Once accepted, the `plan-work` skill turns the design into phases and tasks. Progress is read from the issues, never written into the design.

| Method | Use it when | Example |
| --- | --- | --- |
| Spike or prototype | Feasibility is the question | Folding a few hand-written event files before committing to a storage layout |
| Worked example by hand | Behaviour is described but not pinned down | Tracing two events with the same timestamp to settle ordering |
| Prior-art search | Someone has likely solved part of it | Comparing a tool with two existing ones to find the missing feature |
| Back-of-envelope estimate | Cost or performance decides the design | Sizing a busy repository's records to show search fits in memory |
| Pre-mortem | The design looks finished | Assuming it failed in a year and asking why |
| Argue against it | You are convinced too early | Making the strongest case for the rejected alternative |
| Read what is decided | The design touches existing systems | Checking the accepted ADRs that govern the same code |
| Ask the people affected | Requirements depend on how others work | The users of the tool, or whoever will operate the system |

**Where it lives.** In the repository, as `docs/design/<name>.md`, one file per design in one folder, the way decisions and issues each have a folder. The name is short, lower-case and hyphenated (`event-sourced-issues`) and unique in the repository. The plan and its delivery board take the same name (`docs/plan/<name>.md`, `docs/delivery/<name>.json`). It is changed through pull requests, unless the user asks for a document elsewhere. Review comments and verdicts are committed to the pull request that changes the design, so the discussion stays with it.

## 6. Writing guidance

Write for a busy engineer who knows the domain but not this problem.

- **Lead with the problem.** The first paragraph says what is being built and why it needs a design. A reader who stops there knows whether the rest concerns them.
- **Give information early.** A design is not a story with a reveal: the approach in the overview, then the detail.
- **Concrete over abstract.** Names, numbers, inputs and outputs. Replace "scalable" or "robust" with the load, the failure and what happens.
- **One requirement per line,** marked and with an id. A sentence with two requirements is split.
- **Draw what has shape.** A flow, a state machine or a system context reads faster as a diagram. Tables and lists do not need to become pictures.
- **Link, do not copy.** Point to ADRs, designs, specifications and code instead of restating them.
- **Show your doubts.** Name the weakest part and what would prove it wrong. Uncertainty goes under Open questions, not into confident prose.
- **Plain language.** No internal acronyms or team names without explanation.
- **Short as possible, long as necessary.** Cut what a reviewer does not need to judge the design.
- **Only the owner's facts.** Proposals you add (a non-goal, a hosting choice) are marked as proposals or listed as open questions until the owner confirms them.

## 7. Reviewing a design

A reviewer tests whether the design meets its goals at an acceptable cost while change is still cheap. Run the mechanical checks first and report them, then the judgement.

### The mechanical checks

`scripts/check-design.mjs` in this skill's folder checks what a script can judge, so the review starts from findings rather than from a reading of the draft by the agent that wrote it:

```sh
node <skill>/scripts/check-design.mjs docs/design/<name>.md
```

It refuses (as errors) a title that doesn't start "Design document: ", a missing or misplaced section, a requirement without an id or without one MUST, SHOULD or MAY, an id used twice, an open question without an id, fewer than two alternatives, and alternatives without doing nothing. It warns about two requirements on one line, worked examples without an expected result, an overview that doesn't name its weakest part, missing non-goals, phases or dates, and more than about ten pages. It exits 1 on an error. Fix every error before asking anyone to read the design; a warning the author keeps is answered in the pull request.

Once the design is being built, add `--refs` with the directories that hold the tests (and the code, if it names requirement ids): every MUST no file names is reported, because it is untested or no longer true. That is how drift between the design and the code is found while the design is still living (principle 7). `--json` gives the findings and each requirement's references as one `design-check/v1` document.

The script doesn't judge whether a non-goal could have been a goal, whether an alternative is a straw man, whether a test exists for each MUST that the code could not pass, or whether the design contradicts an accepted ADR. Those are the checklist's judgement items, below.

### Checklist

- [ ] After the first paragraph I know what is being built and why it needs a design.
- [ ] The ambiguity it resolves is real; this is not an implementation manual.
- [ ] All ten sections are present, in order, or it is a mini design that says so.
- [ ] Every non-goal could reasonably have been a goal.
- [ ] The overview lets me predict the shape of the detailed design.
- [ ] At least two real alternatives are described, including doing nothing, each with the trade-off that ruled it out.
- [ ] Every requirement has an id and a MUST, SHOULD or MAY, and a test could be written for each MUST.
- [ ] The behaviour hardest to picture has a worked example with an exact result.
- [ ] Security, privacy, observability and agent use are each addressed, even if only to say why they do not apply.
- [ ] It does not contradict an accepted ADR or design without saying so.
- [ ] Claims about feasibility or performance rest on a spike, an estimate or a source.
- [ ] The weakest part is named, with what would prove it wrong.
- [ ] Every open question has an id and someone who decides it.
- [ ] It holds no project plan or dates, and decisions already made are listed for ADRs.
- [ ] It fits in ten pages, or explains why it cannot be split.

### Review format

1. **Agent review first.** Run `check-design.mjs`, then check what it can't: requirements without examples, contradictions with accepted ADRs. The author fixes what it finds.
2. **A few close readers next.** Two or three people who know the problem best bring it to a stable version before wider review.
3. **Review by commit.** Comments and verdicts go into the pull request that changes the design.
4. **Walk through what is open,** one thread or question at a time, until each ends as an edit, an ADR or a dropped question.
5. **End with one of four outcomes:** accept, return to draft, reject or withdraw, with the reason written down. A design is never accepted with open questions.

### Who reviews

The agent that drafted the design never reviews it: it checks the draft against the same picture it drafted from, and misses what that picture missed. Give the review to a fresh agent (a subagent, or a new session) with only the design, all of section 7 (the mechanical checks, the checklist and the review format) and the records the design cites, never the conversation that produced it. The drafting agent fixes what the reviewer finds and answers the rest in the pull request. Where no fresh agent can be started, say so in the reply, so the author weighs the review as the drafter's own.

### What changed after a review

A fix is new text, and nobody but its author has read it. The same goes for a change that an owner's answer led to.

- **The reviewer reads every change.** Give it the diff since its last reading: the same reviewer where it can be resumed, otherwise a new fresh one with the earlier findings. It checks that each finding is fixed, reads the changed parts as new text, and looks for contradictions with the rest. In a walk through open questions, one reading after the last answer is enough. Corrected spelling needs none.
- **Repeat until nothing has changed since its last reading.** After three rounds with changes still coming, stop and ask the owner, with what is open and which parts are unread.
- **Don't ask the owner to accept or merge a design with unread parts.** Where no reviewer can be started, name those parts in the reply, before that request. The pull request's description alone is not enough.
- **An acceptance with a change attached** ("accepted, but change X") holds once the change has been read. Have it read before the merge and before planning starts, and go back to the owner only if the reading leads to anything beyond X. Where no reviewer can be started, show the owner the changed text and say that nobody else has read it: their yes settles it.

### Common failure modes

| Failure mode | How it shows | Fix |
| --- | --- | --- |
| Implementation manual | Steps to build it, no alternatives, no trade-offs | Write the code instead, or find the real choice and design that |
| Straw-man alternatives | The rejected options were never viable | Describe the best version of each, including doing nothing |
| Negated goals | "The system should not lose data" as a non-goal | Non-goals are reasonable goals you chose to drop |
| Hidden decisions | Choices made inside the detailed design without comment | Lift each into an open question, then an ADR |
| Requirements in prose | "It should probably handle retries" | One line, one id, MUST, SHOULD or MAY |
| Abstract all the way down | "Scalable", "robust", "seamless" | Numbers, inputs, failure cases and a worked example |
| Plan in the design | Phases, dates and task lists | Move them to the plan; keep the design |
| Confidence without evidence | "This will be fast enough" | A spike, an estimate or a source |
| Too long | Twenty pages nobody finishes | Split into several designs or a mini design |
| Review without end | Rounds of comments, nothing decided | Walk the open threads and end with an outcome |
| Fixed and not read again | A mistake in a fix, or in the part an owner's answer added | Have the reviewer read each change before asking for acceptance |
| Accepted with open questions | "We will figure it out during implementation" | Decide, or drop the question with a reason |
| Silent drift | The doc says one thing, the code another | Run `check-design.mjs --refs` while it is built and update it; after that, an erratum or a successor design |

A well-formed design can still be the wrong design. These patterns make a design clear, reviewable and honest about its trade-offs; they do not replace judgement.

## 8. The reply

- **After writing:** one short paragraph on the approach and its weakest part, the open questions that need the owner, and the link to the pull request or the doc. No recap of the design. Say whether a fresh agent reviewed it, or the review was the drafter's own, and that it has read the version you hand over. Where no reviewer could be started, name the parts that nobody else has read.
- **After a review:** the outcome you recommend, then the checklist items that failed, most important first, each with the fix. What passes needs no mention.

## Sources

- Malte Ubl, [Design Docs at Google](https://www.industrialempathy.com/posts/design-docs-at-google/) and [Design docs – A design doc](https://www.industrialempathy.com/posts/design-doc-a-design-doc/)
- [The IETF RFC series](https://www.ietf.org/process/rfcs/), and the RFC processes of [Rust](https://github.com/rust-lang/rfcs), [CockroachDB](https://github.com/cockroachdb/cockroach/tree/master/docs/RFCS) and [Triton](https://github.com/TritonDataCenter/rfd)
- Kushnir et al., [Design Docs Are All You Need](https://arxiv.org/html/2609.05364v1)
- [RFC 2119](https://www.rfc-editor.org/rfc/rfc2119): the meaning of MUST, SHOULD and MAY
