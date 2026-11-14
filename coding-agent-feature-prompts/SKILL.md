---
name: "coding-agent-feature-prompts"
description: "Use when choosing the next feature for a project and writing the implementation prompt to hand to an autonomous coding agent (Kiro, Claude Code or similar), when writing that prompt for a feature already chosen, or when revising such a prompt. Typical asks: \"what should I build next\", \"write the prompt for the agent\", \"write the next Kiro prompt\"."
---

# Coding-agent feature prompts

The user hands your prompt to an autonomous coding agent that works on their repo with nobody watching. Your job is to make that agent build the right thing, at the right breadth, finish without needing an answer from anyone, and prove it worked with evidence the user can check. The prompt is the deliverable. You do not implement the feature.

## 1. Match the work to the request

- **Choose a feature and write the prompt:** follow sections 2 to 7.
- **Feature already chosen:** skip section 4. Ground yourself in the code and data the feature touches, and confirm it hasn't already landed.
- **Revise a prompt:** re-check only what the change affects, and drop constraints the change makes moot (e.g. "the agent runs in the cloud" removes local lock concerns). Unless told otherwise, return the whole prompt rewritten, not a patch.

## 2. Ground yourself before recommending anything

- Read the commit history, the open pull requests, the pages or views and the docs. Never recommend a feature that has already landed. Never assume one has landed because a prompt was written.
- Re-read the design doc's candidate list and build order, if there is one, and check which data is actually available in production, not just merged.
- Read the code the feature touches: the extension points (routes, queries, shared libraries, API handlers, data exports) and any seams earlier work left for later features.
- Read the repo's own agent instructions (AGENTS.md, CLAUDE.md, steering files). What they already tell the agent, the prompt points to and doesn't repeat.
- Verify external facts that may have changed (API deprecations, endpoint renames, rate limits, licences) against the primary docs.
- If the user pastes a conversation with the agent, check its claims. Correct wrong ones in one or two plain sentences before the prompt (e.g. "the endpoint accepts item IDs only, so collections must be expanded first").
- If you can't reach the repo or the docs, ask for the files you need. If you still have to proceed, mark what you couldn't verify and make checking it part of the prompt's audit step. Never present an unverified assumption as fact.

## 3. Know the agent's situation

The prompt is only as good as its fit to what the agent can do. Unless the user says otherwise, assume:

- **Nobody answers mid-run.** Anything the agent would ask, the prompt has to answer already, or give a default to take and record.
- **It can read and write the repo, run the tests and builds, and open a PR.** Check which commands exist and name them.
- **It has no write access to AWS.** It can't deploy, create resources or change deployed ones. Read access (production data, logs) varies: find out, and if you can't, write the prompt so it works without it.
- **AWS behaviour is proven against the AWS Emulator**, not a deployment. It runs locally and in CI without an account; SDK and CLI calls go to it with credentials it issues, and each started copy has its own port, keys and in-memory state. Know its limits: an unsupported operation returns 501, fidelity varies by API and is strongest for control-plane calls, and state is gone when it stops. During grounding, look up the APIs the feature uses in the fidelity report (https://docs.aws.amazon.com/emulator/latest/userguide/fidelity.html), so the prompt says which behaviour the emulator can prove and which it can't.
- **Deployment and anything after it stays with the user.** The prompt never asks for it. It asks the agent to list what to check after deploy.

When the feature needs real data the agent can't reach, get the numbers or a sample yourself during grounding and put them in the prompt, or name the fixture to use.

For a project that isn't on AWS, ask the same question: what can the agent run that shows the real behaviour (a command transcript, a simulator, a local server, a fixture of real data)?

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
- You are running unattended. Don't wait for answers. Where this prompt is
  silent, take the most reasonable reading, note it under "Decisions" in the
  PR, and continue.
- If the code contradicts this prompt, the code wins. Make the smallest
  deviation that keeps the goal, and list it under "Decisions".
- You can't deploy or write to AWS. Prove AWS behaviour against the AWS
  Emulator with <the test command / how it is started here>. If an operation
  returns 501 or <a known fidelity gap>, test that part against a stub and
  list it under "Not proven".
- If one step is blocked, skip it, finish the rest, and report it. Stop only
  on the condition named in step 1.

Later work that builds on this, so it isn't built too narrowly
- <Later feature> will need <specific thing>. So <design constraint: pluggable
  source, pure function, shared module, versioned format, policy function
  behind one call site>.
- <Longer-term design, e.g. a backend or continuous process>: <constraints it
  imposes, e.g. append-only cache rows, newest record wins, TTLs, resumable
  under a time limit, logic reusable server-side>.

1. Check the data/API first, and report before building
   - <Concrete audit questions with numbers to report.>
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
   - Run <the project's full test suites and builds, by name>.
   - Open a PR. In the description, give:
     Evidence: <the evidence below>.
     Decisions: what you decided where this prompt was silent or wrong.
     Not proven: what the emulator or your access couldn't show.
     After deploy: what I should check once it is live.
     Next: <what was left out of scope>.
```

### Scale it to the feature

The skeleton fits a substantial feature. Cut what a smaller one doesn't need:

- **Always keep:** the goal, how to work, the build steps, and tests and finish.
- **How to work:** drop a line the repo's agent instructions already cover, and the AWS line when the feature touches no AWS.
- **Later work:** omit this when nothing depends on the feature. Never invent later work to fill the section.
- **Audit step:** omit this when the feature relies on no data or external API whose state is in doubt. Then "How to work" names no stop condition.
- **Wire it in:** include this only if the project has such places and the feature affects them.
- **No design doc:** take later work from the user, the roadmap or open issues, and point the opening line at the source files alone.

## 6. Rules for the content

### Keep the agent moving

- **Answer the questions in advance.** Every decision the agent could stall on gets an answer or a default in the prompt, with the reason, so the agent can judge the cases you didn't foresee. Phrases like "confirm with me" or "check with the user" don't belong in the prompt.
- **Stop only for what invalidates the plan.** Name that condition, one or two at most, in the audit step. Anything smaller is a decision to make and record, or a step to skip and report. A stopped run still ends in a draft PR with the numbers and the reason.
- **Never ask for what the agent can't do.** No deploy steps, no console steps, no "verify in production". What only the user can do goes under "After deploy" in the PR.
- **One prompt, one reviewable PR.** If the audit's outcome would change the design, or foundation plus visible feature is more than one review, split it. Write the first prompt and say in the reply what the second will cover.

### Get the right thing built

- **Name the later work.** List the later features that will build on this, and what each needs from it. This is the single best guard against a too-narrow implementation. Turn each need into a concrete design constraint.
- **Audit before building.** When the plan depends on data or an API, step 1 checks it and reports numbers. Spikes go here: whether a write operation is permitted, whether an endpoint is alive, match rates on a sample of 50.
- **Be honest about uncertainty.** "Unresolved" beats a guess. Unknown items are shown and counted, never silently dropped. No fuzzy matching where a wrong match poisons later joins. Reconstructed constants (thresholds nobody published) are labelled as inferred and kept tunable in one place.
- **Reuse, don't fork.** Point to the existing component, helper, cache or endpoint style to extend. One definition of a rule (e.g. SQL safety) shared by client and server.
- **Be concrete, and only about what you read.** Table and column names, file paths, routes, defaults (length 20, TTL 30 days, batch 100), formulas, and the scoring rule with the reasoning behind it. Name only what you saw in the repo. For the rest, describe what to find and have the agent report what it found.
- **Safety, privacy, licensing.** Secrets go in a secret store, never in code. Data stays behind the existing access gate. Respect rate limits and User-Agent rules, with no personal email in code. Licensed or scraped data is downloaded by an import command, never committed, and carries visible attribution.
- **Foundation work gets one small visible win**, a sliver of a future feature, so it is proven end to end and isn't pure plumbing.
- **Scope explicitly.** Say what is out of scope now, and that it goes under "Next" in the PR.

### Make it provable

- **Make the PR description the acceptance test.** Ask for evidence the agent can produce where it runs, and pick evidence that would expose failure, not just success. Choose it by what the feature produces:
  - Data or ranking: the top 10 or 20 real results, coverage numbers (also weighted by usage), request counts, durations and cost.
  - API or infrastructure: the requests and responses from the emulator run including one refusal, the synthesised template's diff, the permissions added.
  - CLI or tool: a command transcript with one failing input.
  - UI: screenshots of named states.
- **Ask for what wasn't proven.** A 501 from the emulator, a known fidelity gap, behaviour only a deployment shows: the agent lists these, and they become the user's checks after deploy.

## 7. The reply around the prompt

- Before the prompt: one short paragraph on what to build and why, plus any corrections from fact-checking.
- After the prompt: one or two sentences on what to look at first in the PR, and what it will tell the user (e.g. "if the top results are all the most popular items, the ranking needs damping by popularity").
- Add a Sources list when anything was looked up.
- No recap of the prompt, and no long preamble.
