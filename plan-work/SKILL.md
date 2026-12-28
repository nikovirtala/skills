---
name: "plan-work"
description: "Use when a design is ready to become work: splitting a design doc into phases, gates and tasks of one pull request each, recording them as issues, building the delivery board, or revising such a plan. Typical asks: \"plan the work\", \"break the design into issues\", \"what are the tasks\", \"split this into PRs\", \"make the delivery board\", \"this task is too big\"."
---

# Plan the work

A design says what to build and why. A plan says in which order, in which pieces, and how anyone can tell a piece is done. Your job is to turn an accepted (or nearly accepted) design into a plan that people and coding agents can run task by task, that keeps `main` releasable the whole way, and whose progress is read from the issues, not written into prose. The plan is the deliverable. You do not implement the tasks.

## 1. Match the work to the request

- **A new plan from a design:** sections 2 to 8.
- **New tasks or phases for an existing plan:** ground yourself (section 2), then sections 5 and 6 for the new work only, in the same plan. Existing ids never change.
- **A new design in a repository that already has plans:** a new plan with its own name (section 6). Never add its phases to a finished plan.
- **A task turned out too big:** split it (section 5, "Splitting"). Never stretch it.
- **"Where are we?":** run the board script without a flag (section 7), read the issues it points at, and answer. Change nothing.

## 2. Ground yourself first

- Read the whole design doc: its requirement ids, open questions, worked examples, migration and anything it says must keep running. Read the decisions it lists as ADRs to record.
- Read what is already decided and already planned: the decision log (`adr list`, or `adr_search` over MCP) and the issue log (`issues list`, `issues search`). Never plan work that exists, and never plan against an accepted decision without saying so.
- Read the repository's agent instructions (`AGENTS.md`, `CLAUDE.md`, steering): branch and commit naming, CI, who deploys, which steps only a person can do and how such a pull request is labelled. The plan follows them and doesn't repeat them.
- Read the code and infrastructure the design touches, enough to name real files, stacks and commands in the tasks. Name only what you saw.
- If the design still has open questions, they become the first phase. They are never hidden inside a build task.

## 3. Shape the plan: phases and gates

- **Phase 0 decides.** One task per open question (a spike that reports, or a decision to make), and one task that records the design's ADRs and marks the design accepted. Gate 0: the design is accepted, and every question deliberately deferred names the phase that closes it.
- **A phase delivers one capability, and ends at a gate.** A gate is observable: a number, a run, or something a person can now do ("I can sign in", "a week of dual-run with zero differences", "four sleeves read as one blog in the preview"). "Phase complete" is not a gate.
- **Order by dependency and risk.** The riskiest question goes first. Tasks that need nothing from a person go early in each phase, so agents are never idle waiting.
- **Name the one phase that changes what users see,** if there is a cut-over, and keep everything before it invisible to them.
- **No dates.** The order and the gates matter; the pace is however fast the work goes.
- **Draw the roadmap**: a Mermaid flowchart of phases and gates, top to bottom, with the cut-over phase highlighted and any phase that can start early drawn with a dashed edge.

## 4. Write the ground rules

State the rules every task follows, and define "keeps running" in concrete terms (which site keeps serving, which data keeps updating). Start from this set and keep only what applies:

1. **Build beside, then switch.** New things live in their own stack, folders or routes. No task before the cut-over changes what users get.
2. **One task, one pull request.** Each can be merged and deployed by itself, and each leaves `main` releasable.
3. **Every task has a way back.** A flag, a separate stack or a revert, never a data repair. A step that moves data forward is an idempotent task with a dry run.
4. **Dual-run before trusting,** and **parity is the proof**: a replaced thing counts as moved only when it gives the same result as the old one, or the difference is listed as intended.
5. **Nothing old is removed until its gate.**
6. **A phase ends at its gate.** Later tasks may be built ahead, but nothing depends on a phase until its gate is met, and nothing deploys ahead of its gate unless it is inert.

A greenfield project drops rules 1, 4 and 5. Add a project's own rules only when a task would otherwise break something.

## 5. Cut the tasks

Every task has:

- **An id, `<phase>.<n>`,** unique within its plan, stable forever and never reused. Another plan may have its own `0.1`. With the plan's name it becomes the branch name and the scope of the pull request's title: `<plan>/<id>-<slug>` and `<plan>(<id>): …` (`platform/4.5-fresh-releases`, `platform(4.5): …`), or `<type>(<plan>/<id>): …` where the repository's commit lint fixes the types. The issue's title starts with the plan's name and the id, `<plan>/<id>` (`platform/4.5 Show fresh releases`), because the next plan in the same log has a 4.5 too.
- **What changes,** in one to three sentences naming the files, stacks, routes or commands, and the requirement ids it implements, the question ids it closes and the ADRs it follows.
- **Done when:** evidence the pull request will show. Test output, a count, a parity report, screenshots of named states, a command transcript with one refusal. Never "works" or "is implemented".
- **Its dependencies:** only real ones, on data or code another task produces. Phase order is not a dependency.
- **Whether a person is needed.** Anything a test, CI or the pipeline can show belongs to the agent. Only what nobody else can do stays with a person (a portal, a second account, a secret only they hold, a look or a decision only they can make), and the task carries the repository's label for that.

**Sizing.** A task is right when one person can review it in one sitting and it is releasable alone. Split it when its Done when joins unrelated outcomes with "and". Merge or reorder when it can't be tested without the next task.

**Splitting.** A task that proves too big keeps its id for the part it still does, and each part split off gets the next free number in its phase: `3.4` is narrowed and `3.11` is added. Ids are always `<phase>.<n>`, never with letters. The issue keeps its history; a part that becomes its own issue links back with `relates-to`.

**Coverage.** Before you record anything, check and print a short table:

- every MUST requirement is met by some task's Done when;
- every open question is closed by a Phase 0 task, or deferred to a named phase;
- every ADR the design lists has a task that records it;
- every gate can be checked by something a task produces.

A gap is a missing task or a design question, and you say which.

The table is your own reading of your own plan, so the board script checks the first two lines again from what was recorded: for every active plan whose Notes link a design doc in the repository, `build-board.mjs` warns about each MUST (not withdrawn) that no task names in its Goal, Notes or Done when, and each open question that no task or phase names. A task names the requirement ids it implements and the question ids it closes; a phase that a question is deferred to names the question in its Notes. The plan's pull request fixes every warning before review (section 7), and every later build repeats the check, so a task that is narrowed or split can't silently drop a MUST.

## 6. Record the plan: the issues are the source of truth

Where the repository uses `issues` (the ark issue tracker), the plan lives there and nowhere else. A repository can hold many plans, one per design, each with a short name:

- **One issue for the plan,** titled `Plan: <name> — <title>`, where the name is the file name of the design (`docs/design/<name>.md`), short, lower-case and hyphenated (`blog`, `platform`, `sleeves`), and unique in the repository. Goal says what the plan delivers, Notes link the design doc (`[design doc](docs/design/<name>.md)`), and Done when is "every gate is met". It is closed as done when the last gate is met, and the plan is then finished; its board stays readable as a record.
- **One issue per phase,** `part-of` the plan, titled `<plan>/<n> <name>` (`platform/4 Build beside the old site`), Goal the phase's intro, Done when the gate. Label `cutover` on the phase that changes what users see and `parallel` on one that may run beside the others. It is closed only when the gate is met, with a reason that gives the evidence.
- **One issue per task**, `part-of` its phase (`--parent`), titled `<plan>/<id> <what changes>` so the plan and the id survive wherever the issue is listed, with Goal, Notes (the requirement and question ids, the design section) and Done when. Add `depends-on` for real dependencies, `implements` for each ADR it carries out, and the labels for type (`type:spike`), person-needed and `deferred`.
- **Older plans keep their titles.** Plans recorded as `Phase <n>: <name>` and `<id> <what changes>`, without the plan's name, stay as they are, and new phases and tasks in them follow their form. The board script reads both.
- **New phases join their plan.** A phase added later to an active plan is part-of that plan and takes the next number. A finished plan stays finished: new work on the same area is a new design and a new plan.
- **Open them in one branch and one pull request** (`<plan>/plan`), with the CLI's `--json` or the `issues_open` MCP tool. Never write event files by hand. If the repository has no board yet, the same pull request sets it up (section 7).

The plan document (`docs/plan/<name>.md`, the same name as the design and the plan's board) keeps only what doesn't change task by task: the roadmap diagram, the ground rules, "keeps running", each phase's intro and gate, and the hand-off rules (section 8). It links to the phase issues and holds no task tables, because a table and an issue log would have to be kept in step by hand.

Without an issue tracker in the repository, the tasks go in the plan document as tables (`| Id | Task | Done when |`), and a finished task's row starts with a bold status note: `**Done <date>: PR #<n>, <evidence>.**`

## 7. The delivery board

The boards are derived from the issues and the pull requests each time someone looks. Their data is never committed, so no change has to rebuild it. The template is in this skill's `board/` folder:

- `index.html` is the page. Without parameters it lists the plans: active ones first, then finished ones, each with its progress, its gates and its next gate. With `?plan=<name>` it shows that plan: progress, the next gate and what needs attention, then a roadmap with one lane per phase ending in its gate, or the same tasks as a board in columns. A task opens its Done when, its issue, its requirements and its pull requests.
- `build-board.mjs` builds the index and each plan's board from the issue log (`issues list --all --json`) and the repository's pull requests (the GitHub REST API through `gh`), prints where each plan stands with its next gate, the tasks under way and every warning, and exits: with 1 when there is a warning. With `--serve` it serves the page to this computer only, opens it, and runs until it is stopped. It reads the conventions of sections 5 and 6, warns about a phase that is part of no plan, and checks each active plan's coverage of its design (section 5).
- `build-board.test.mjs` holds its tests; run `node --test` from the root of this skills repository after changing the script.

A task's state on the board follows from its issue and its pull requests: done (closed as done), deferred (labelled, or closed any other way), in review (an open pull request), "merged, not marked" (a merged pull request but the issue still open, which needs the evidence and the close), in progress (started), or to do.

Setting up the board is part of recording the plan, never a later step. When `docs/delivery/` doesn't exist, the plan's pull request adds it with a `board` script in the repository's task runner (`package.json`, `mise.toml`), the agent instructions' line about it (below) and the links to it from the plan document and the README. When it exists and its `build-board.mjs` or `index.html` is older than this skill's, the same pull request copies the newer one, keeping what the repository changed in it: an old script finds no phases in a plan with the titles of section 6. Open the issues in that branch first, so the board you check there is never empty, and fix every warning before asking for review. If the board can't show some of the plan's issues, say so in the reply as a gap; don't leave the board out.

To set it up, copy `index.html` and `build-board.mjs` to `docs/delivery/`, make this the `board` script, for people:

```sh
node docs/delivery/build-board.mjs --title "<project> delivery" --serve
```

An agent never runs that script, because it doesn't stop. It runs the file itself, without `--serve`:

```sh
node docs/delivery/build-board.mjs
```

The board is local: never deployed, never built in CI. It shows the issue log as it is in the working tree, so check out `main` to see where the work stands. Without `gh` the boards are built from the issues alone.

Add one line to the repository's agent instructions saying so, for example: "The delivery board is built from the issues when someone looks, and its data is never committed. Agents run `node docs/delivery/build-board.mjs`, which prints where the plans stand and any warnings. `pnpm board` serves the page for people and doesn't stop."

A repository whose board data is still committed moves over in its next change: copy the two files again, or carry over what its own page changed, put `--serve` in place of `--out` in its `board` script, delete the JSON files, and bring the agent instructions and the active plans' documents in line with this section and the next.

## 8. Hand the work over

Write these rules into the plan document, and follow them:

- **A task starts when what it reads exists,** whatever its phase. `issues ready` gives the order. Parallel tasks each get their own session and branch from `main`; pull requests are never stacked.
- **One task, one prompt.** Write it with the `coding-agent-feature-prompts` skill as a feature already chosen: it names the task id, the requirement ids, the Done when and the design section to read.
- **The pull request shows the evidence** its Done when asks for, and closes the task's issue in the same change, with a reason saying how each condition was met.
- **A gate is checked, not assumed.** When a phase's last task merges, check the gate and close the phase issue with the evidence, or open the task that is missing. When the last gate is met, close the plan issue too.
- **No pull request only for the records.** What changes in the issues travels with work: a task's close and the follow-ups its author or reviewer finds go in the task's own pull request. A gate that can only be checked after the deploy is closed in the plan's next pull request, and so is what someone notices in use. Only when no more work is coming do the last closes get one of their own.

## 9. The reply

- One short paragraph: the number of phases and tasks, the first task and why it goes first.
- The coverage table's gaps, and anything you couldn't place.
- The tasks that need a person, in one list, so the owner sees their part at once.
- The link to the plan's pull request, and how to open its board locally (section 7).
- No recap of the plan.
