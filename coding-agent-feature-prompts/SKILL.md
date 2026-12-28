---
name: "coding-agent-feature-prompts"
description: "Use when choosing the next feature for a project and writing the implementation prompt to hand to an autonomous coding agent (Kiro, Claude Code or similar), when writing that prompt for a feature already chosen, or when revising such a prompt. Typical asks: \"what should I build next\", \"write the prompt for the agent\", \"write the next Kiro prompt\"."
---

# Coding-agent feature prompts

The user hands your prompt to an autonomous coding agent that works on their repo with nobody watching. Your job is to make that agent build the right thing, at the right breadth, finish without the user's intervention, and prove it worked with evidence the user can check. The prompt is the deliverable. You do not implement the feature.

## 1. Match the work to the request

- **Choose a feature and write the prompt:** follow sections 2 to 7.
- **Feature already chosen:** skip section 4. Ground yourself in the code and data the feature touches, and confirm it hasn't already landed.
- **Revise a prompt:** re-check only what the change affects, and drop constraints the change makes moot (e.g. "the agent runs in the cloud" removes local lock concerns). Unless told otherwise, return the whole prompt rewritten, not a patch.
- **A PR fell short of its prompt:** section 9.

## 2. Ground yourself before recommending anything

- Read the commit history, the open pull requests, the pages or views and the docs. Never recommend a feature that has already landed. Never assume one has landed because a prompt was written.
- Re-read the design doc's candidate list and build order, if there is one, and check which data is actually available in production, not just merged.
- Read the code the feature touches: the extension points (routes, queries, shared libraries, API handlers, data exports) and any seams earlier work left for later features.
- Read the repo's own agent instructions (AGENTS.md, CLAUDE.md, steering files). What they already tell the agent, the prompt points to and doesn't repeat.
- Verify external facts that may have changed (API deprecations, endpoint renames, rate limits, licences) against the primary docs, on the day. Never write the state of a fast-moving tool from recall.
- Look up the latest stable release of what the repo pins and of anything the feature adds, and write the prompt against those versions' docs.
- Settle every open question you can by research now, so the prompt carries the decision and its source instead of a question for the agent.
- If the user pastes a conversation with the agent, check its claims. Correct wrong ones in one or two plain sentences before the prompt (e.g. "the endpoint accepts item IDs only, so collections must be expanded first").
- If you can't reach the repo or the docs, ask for the files you need. If you still have to proceed, mark what you couldn't verify and make checking it part of the prompt's first step. Never present an unverified assumption as fact.

## 3. Know the agent's situation

Unless the user says otherwise, assume:

- **Nothing may depend on the user until the PR.** No answer, approval, credential, deploy or console click arrives mid-run.
- **It has the repo, the tests and builds, the docs and the web, and it opens a PR.**
- **It can read from AWS but not write.** It can query production data, read logs and describe deployed resources, so the prompt names where the real data lives and what to measure. It can't deploy or change anything.
- **New AWS behaviour is proven against the AWS Emulator.** The agent has AWS's `aws-emulator` skill for installing, starting and connecting it, so the prompt names the skill and doesn't spell out the steps. The emulator doesn't evaluate IAM or resource policies the way AWS does, so permissions are never proven there.
- **Deployment stays with the user; what follows is kept as small as it can be.** The prompt never asks the agent to deploy. Whatever a test, a CI job or a local run can show, the agent proves before the PR is done. Only what nothing but the user can do or judge goes under "After deploy" (a secret only they hold, a sign-in only they can do, a look or a decision only they can make), each item with the reason no test can show it.
- **CI is the agent's to read.** Where the agent's sandbox can't run a suite (a desktop app, a real agent CLI, a browser), CI can. The agent pushes, waits for CI, reads its results and artifacts (logs, screenshots) with the GitHub CLI, and fixes what fails before it calls the PR done. "CI runs them" is never a reason to hand a check to the user.
- **In a Kiro cloud session, nothing outlives the command that started it.** Everything a command started is killed when it ends, also with nohup, setsid, disown or tmux, and `/tmp` is emptied (measured on 28 December 2026). An agent that starts a test run in the background and waits for it waits for a dead process, which cost three sessions about half an hour each. So the block in the skeleton's "How to work" goes into every prompt and every follow-up that asks for a long run, unless you know the agent runs elsewhere. It is a workaround: issue `5r8hpktr` says when to take it out.

For a project that isn't on AWS, ask the same question: what can the agent run alone that shows the real behaviour?

## 4. Choose the next feature

- Follow the dependency order: what is unblocked by data that exists today?
- Weigh the value to the project's users against effort. Prefer a feature that also lays a foundation the next ones need.
- Give ONE recommendation, with 2 or 3 sentences of why: what it unlocks, and what it reuses. Optionally name one alternative and the situation that favours it.
- If grounding shows the best next step isn't a feature (broken data, a failing pipeline, a bug that blocks every candidate), say so and write the prompt for that instead.

## 5. Write the prompt: structure

Put it in one plain-text code block, wrapped at about 80 columns, as numbered steps with short sub-bullets. Use this skeleton:

```text
Before you start, re-read <doc, section or planned feature, if any> and
<the specific source files / seams this touches>.

Goal
<One paragraph: what the user sees and does, and the spirit of it.>

How to work
- You are running unattended, and nothing may depend on me until the PR.
  Where this prompt is silent or wrong, or something fails twice the same
  way, read the docs, the source and the release notes, or search the web.
  Decide, and note it under "Decisions" with the link. An experiment is
  fine when you can run it yourself, here.
- You can read from AWS, but you can't deploy or write to it. Prove new AWS
  behaviour against the AWS Emulator, using your aws-emulator skill. You
  may install and start it in your sandbox without asking.
- If you run in a Kiro cloud session (your clones are under
  /projects/sandbox): your shell runs every command in a sandbox of its own.
  When the command ends, everything it started is killed, also with nohup,
  setsid, disown or tmux, and /tmp is emptied. The shell tool's description
  recommends nohup for long commands: don't follow it. Instead:
  - Run builds, tests and other long jobs in the foreground, with the tool's
    timeout parameter set to 1800000 (30 minutes, its maximum; the default is
    2 minutes). Split a job that needs longer.
  - Send the output to a file in /projects/sandbox/logs, never in /tmp, and
    print the exit code and the end of the file in the same command:
    mkdir -p /projects/sandbox/logs; <the project's test command> > /projects/sandbox/logs/test.log 2>&1; echo "exit $?"; tail -n 40 /projects/sandbox/logs/test.log
  - Start a server that a test needs, use it and stop it in one command.
  - Never wait in one command for something an earlier command started: it is
    dead. Poll only what runs elsewhere, such as CI, and with a limit.
  - pgrep -f and pkill -f also match the command you are running. Use the
    process id instead.
  (Workaround, issue 5r8hpktr: leave this block out only when you know the
  agent runs outside a Kiro cloud session.)
- If one step is blocked, skip it, finish the rest, and report it. Stop only
  on the condition named in step 1.

Versions
- Written against <tool and library versions>, checked on <date>. Before
  you start, look up the latest stable release of each and of anything you
  add, and use the latest that fits <the runtime and the repo's other pins>.
- An existing pin that is behind: upgrade it here if it stays within the
  same major version and the tests pass. List a major upgrade under "Next",
  unless this feature needs it.

Later work that builds on this, so it isn't built too narrowly
- <Later feature> will need <specific thing>. So <design constraint: pluggable
  source, pure function, shared module, versioned format, policy function
  behind one call site>.
- <Longer-term design, e.g. a backend or continuous process>: <constraints it
  imposes, e.g. append-only cache rows, newest record wins, TTLs, resumable
  under a time limit, logic reusable server-side>.

1. Settle the open questions before building
   - <Question>: start from <the doc, source or release notes>, decide, and
     cite the link.
   - <Question that needs a measurement>: <a check you can run yourself: a
     read-only query on production data, a call against the emulator, a
     sample of 50 from a public API>. Report the numbers.
   - If <the condition that would invalidate the plan>, stop and build nothing
     further. Open a draft PR with the numbers and the reason.

2..n. <Build steps. Each names concrete tables, columns, routes, files,
   constants, and says what to REUSE ("don't fork X", "extend Y; don't build
   a parallel system").>

n+1. Wire it in
   - <Wherever the project registers new things: exports, allow-lists, status
     reporting, permissions in the infrastructure code, docs.>

Last. Tests and finish
   - Unit tests for <each rule, edge case and refusal, by name>.
   - <Integration tests against the emulator for each AWS call path.>
   - Run <the project's full test suites and builds, by name>. Push, wait
     for CI, read its results and artifacts, and fix what fails before you
     finish.
   - Open a PR. In the description, give:
     Evidence: <the evidence below>, and the versions you used.
     Decisions: what you decided or couldn't settle, with the source links.
     After deploy: only what no test or CI job can show, each with the
       reason. Every step written out in full with what I should see,
       starting from the command that gets me there. A setting only
       I can change is given as commands I run, not clicks: show it,
       change it without losing what is already set, read it back, each
       with the output to expect. Run only the ones that read. Give
       clicks only where no command or API exists, and say so. "Nothing"
       when there is nothing.
     Next: <what was left out of scope>.
```

### Scale it to the feature

The skeleton fits a substantial feature. Cut what a smaller one doesn't need:

- **Always keep:** the goal, how to work, versions, the build steps, and tests and finish. How to work keeps the shell block, also in a short prompt, unless you know the agent runs outside a Kiro cloud session.
- **How to work:** drop what the repo's agent instructions already cover, and the AWS line when the feature touches no AWS.
- **Later work:** omit this when nothing depends on the feature. Never invent later work to fill the section.
- **Open questions step:** omit this when you settled everything during grounding. Then "How to work" names no stop condition.
- **Wire it in:** include this only if the project has such places and the feature affects them.
- **No design doc:** take later work from the user, the roadmap or open issues, and point the opening line at the source files alone.

## 6. Rules for the content

### Keep the agent moving

- **Answer the questions in advance.** Every decision the agent could stall on gets an answer or a default in the prompt, with the reason, so the agent can judge the cases you didn't foresee. "Confirm with me" doesn't belong in the prompt.
- **What's left goes to research, or to an experiment the agent can run alone.** Say where to start reading. A read-only query, an emulator call or a sample from a public API is fine. Anything that needs a deployment, a credential the agent lacks, or the user is not. What still stays open gets a default and a link in the PR.
- **Stop only for what invalidates the plan.** Name that condition in step 1. Anything smaller is a decision to record or a step to skip and report. A stopped run still ends in a draft PR with the numbers and the reason.
- **Never ask for what the agent can't do.** No deploy steps, no console steps, no "verify in production". First ask whether a test, a CI job or a fixture could show it, and ask for that instead. Only what still can't be shown goes under "After deploy".
- **One prompt, one reviewable PR.** If an open question's answer would change the design, or foundation plus visible feature is more than one review, split it. Write the first prompt and say in the reply what the second will cover.

### Get the right thing built

- **Name the later work.** List the later features that will build on this, and what each needs from it. This is the single best guard against a too-narrow implementation. Turn each need into a concrete design constraint.
- **Work against the latest suitable versions.** Suitable means the latest stable release that fits the runtime and the repo's other pins. Both you and the agent check, because releases land between your check and its run.
- **Be honest about uncertainty.** "Unresolved" beats a guess. Unknown items are shown and counted, never silently dropped. No fuzzy matching where a wrong match poisons later joins. Reconstructed constants (thresholds nobody published) are labelled as inferred and kept tunable in one place.
- **Reuse, don't fork.** Point to the existing component, helper, cache or endpoint style to extend. One definition of a rule (e.g. SQL safety) shared by client and server.
- **Be concrete, and only about what you read.** Table and column names, file paths, routes, defaults (length 20, TTL 30 days, batch 100), formulas, and the scoring rule with the reasoning behind it. Name only what you saw in the repo. For the rest, describe what to find and have the agent report what it found.
- **Safety, privacy, licensing.** Secrets go in a secret store, never in code. Data stays behind the existing access gate, and evidence taken from production goes into the PR without personal data. Respect rate limits and User-Agent rules, with no personal email in code. Licensed or scraped data is downloaded by an import command, never committed, and carries visible attribution.
- **Foundation work gets one small visible win**, a sliver of a future feature, so it is proven end to end and isn't pure plumbing.
- **Scope explicitly.** Say what is out of scope now, and that it goes under "Next" in the PR.

### Make it provable

- **Make the PR description the acceptance test.** Ask for evidence the agent can produce where it runs, and pick evidence that would expose failure, not just success. Choose it by what the feature produces:
  - Data or ranking: the top 10 or 20 real results, coverage numbers (also weighted by usage), request counts, durations and cost.
  - API or infrastructure: the requests and responses from the emulator run including one refusal, the synthesised template's diff, the permissions added.
  - CLI or tool: a command transcript with one failing input.
  - UI: screenshots of named states, taken in CI and attached to the PR, beside the design the user accepted when there is one.
- **Test the rule, not only the change.** When the feature touches something with a standing rule (layout, a contract other systems read, an allow-list of where something may appear), ask for a check that holds the rule everywhere it applies, for example after every e2e test or for every producer of a contract, not only for the code the PR changed. A contract the feature reads from another system follows that system's stated rules for unknown values: an enum value it doesn't know is opaque, not invalid.
- **Minimize what's left for the user.** An emulator gap, permissions, behaviour only a deployment shows: the agent lists these under "After deploy", each with why no test can show it. A long After deploy list means tests are missing. When the same kind of check keeps landing there, ask for the CI job, fixture or contract test that would take it over, or file an issue for it.
- **A setting only the user can change is a command, not a click path.** For a branch rule, a registry or a cloud setting, the prompt asks for commands (`gh api`, `aws`, `npm`) that show what is set, change it and read it back, each with its expected output. The agent runs only the reading ones, and bases the change on what they show, so that nothing already set is lost. Clicks are only for what has no command or API, and the PR says so.

## 7. Record the decisions made with the owner

A decision made in conversation, with the owner or on their behalf, is recorded before the work it decides is built, in the repo it governs: an architecture or model decision as a proposed ADR (the repo's adr tool), a design decision in the design spec's Decisions with its date and pull request, standing in the repo's standing. The prompt cites the record, so the agent builds against it rather than against your summary of the chat. The owner accepts the record with the work, or before it. A conversation that ends with decisions only in the chat has left a hole: the next session, the agent and the owner's own tools can't see them.

## 8. Review before the owner

You wrote the prompt, so you can't see what it left out. Before you tell the user a PR is ready to merge, have it reviewed by a fresh agent that wrote neither the prompt nor the code. The code-review skill does that: it starts the reviewer, sets the depth of the review by the change's risk, and names who approves, which is one owner unless the repo's written policy asks for more. Judging the findings stays with you, and so does checking the PR against other open PRs it shares a contract or files with.

Where code-review isn't installed, give the PR, the accepted design and the prompt to a new subagent or session, without your view of the change, and ask for the check below. Where you can't start one, do the check yourself and tell the user that no fresh agent reviewed the PR. Read the diff and the evidence, open any screenshots, and check the PR against the prompt's goal.

When the design or the prompt sets requirements, also check them one by one:

- **List them first,** from the accepted design and the prompt, before you read the PR description: the ones this PR is meant to meet. One that the design's plan gives to another change, or that the prompt puts out of scope, isn't listed. A listed requirement that the design sets and the prompt left out is the prompt's gap (section 9), even when the PR did everything the prompt asked.
- **Give each one the cheapest check that would fail if it weren't met:** a search, a test whose assertion you read, a command you run. Judge by reading alone only what can't be checked another way.
- **Take the expected result from the requirement, never from what the code does now.** A test that asserts the code's current output says nothing about the requirement.
- **Treat the PR description as a pointer to the evidence, not as the evidence.** Open what it refers to. Rerun what is pasted into it, such as a transcript, or find the same result in CI; what you can confirm neither way is not checked.

Then write a short review note: what you looked at, what you found, and each requirement as met, not met or not checked, with how you know. Mark every miss that the PR's own tests had passed, so that it shows over time whether this check earns its place. Either way, "ready to merge" comes after the review, an owner approves, and a requirement that isn't met goes to section 9.

When you steer a running session, check that the message ran as a turn before relying on it. Launch only as many sessions as you can review this way.

## 9. When a PR falls short

A review that finds the PR short of its goal starts the next change; it doesn't end at the report. What comes back from the author is new code: review what changed, through section 8, before you call it ready. With something still to fix after the third review, stop and ask the user. Before you write anything, name which of three gaps it was, by evidence: the prompt's line beside the diff or the PR description that missed it.

- **The prompt's gap.** The prompt was silent, ambiguous or wrong where the agent went astray, and the agent's reading was a fair one. Revise the prompt (section 1) and say in the reply which line changed and why.
- **The agent's gap.** The prompt was clear and the agent didn't follow it, or stopped early. Send the session a follow-up turn that quotes the step it missed and names the evidence still owed. A second miss of the same step gets a fresh session, with the prompt revised so that step comes first.
- **The skill's gap.** The same kind of miss has happened before, on another feature or another prompt, so no one prompt is to blame. Fix the prompt in hand, then propose an edit to this skill: one rule, in the section where the next prompt will meet it, with the pull requests that showed it.

A miss that is none of the three (a dependency released a breaking change, a service was down) is reported as that, and nothing in the prompt or the skill changes. Never call a miss the agent's when the prompt's line could fairly be read the agent's way.

## 10. The reply around the prompt

- Before sending, read the prompt for anything it leaves to the user that a test could show, and move it into the build steps.
- Before the prompt: one short paragraph on what to build and why, plus any corrections from fact-checking.
- After the prompt: one or two sentences on what to look at first in the PR, and what it will tell the user (e.g. "if the top results are all the most popular items, the ranking needs damping by popularity").
- Add a Sources list when anything was looked up.
- No recap of the prompt, and no long preamble.
