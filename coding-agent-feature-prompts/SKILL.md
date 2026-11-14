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

## 2. Ground yourself before recommending anything

- Read the commit history, the open pull requests, the pages or views and the docs. Never recommend a feature that has already landed. Never assume one has landed because a prompt was written.
- Re-read the design doc's candidate list and build order, if there is one, and check which data is actually available in production, not just merged.
- Read the code the feature touches: the extension points (routes, queries, shared libraries, API handlers, data exports) and any seams earlier work left for later features.
- Read the repo's own agent instructions (AGENTS.md, CLAUDE.md, steering files). What they already tell the agent, the prompt points to and doesn't repeat.
- Verify external facts that may have changed (API deprecations, endpoint renames, rate limits, licences) against the primary docs. Look up fast-moving tools (the AWS Emulator, SDKs, the agent's own tooling) on the day. Never write their state from recall.
- Check versions before you write anything that depends on them. Read what the repo pins (runtime, framework, SDKs, infrastructure library and its CLI, the emulator) and look up the latest stable release of each, and of anything the feature adds. Write the prompt against those versions' documentation, and state the versions and the date you checked in the prompt.
- Settle every open question you can by research now, so the prompt arrives with the decision and its source instead of a question for the agent.
- If the user pastes a conversation with the agent, check its claims. Correct wrong ones in one or two plain sentences before the prompt (e.g. "the endpoint accepts item IDs only, so collections must be expanded first").
- If you can't reach the repo or the docs, ask for the files you need. If you still have to proceed, mark what you couldn't verify and make checking it part of the prompt's first step. Never present an unverified assumption as fact.

## 3. Know the agent's situation

The prompt is only as good as its fit to what the agent can do without the user. Unless the user says otherwise, assume:

- **Nothing may depend on the user until the PR.** No answer, approval, credential, deploy or console click arrives mid-run. Anything the agent would ask, the prompt answers already, or tells the agent how to settle alone.
- **It can read and write the repo, run the tests and builds, read docs and search the web, and open a PR.** Check which commands exist and name them. Research needs network access, so check what the agent's sandbox allows. If it is restricted, the prompt names the hosts it relies on, so the user can allow them.
- **It can read from AWS but not write.** It can query production data, read logs and describe deployed resources. It can't deploy, create resources or change deployed ones.
- **Deployment and anything after it stays with the user.** The prompt never asks for it. It asks the agent to list what to check after deploy.

The agent reads real data from AWS itself, so the prompt names where it lives (the table, bucket or log group) and what to measure. For data it can't reach, outside AWS or behind another gate, get the numbers or a sample yourself during grounding and put them in the prompt, or name the fixture to use.

For a project that isn't on AWS, ask the same question: what can the agent run alone that shows the real behaviour (a command transcript, a simulator, a local server, a fixture of real data)?

### AWS behaviour is proven against the AWS Emulator

The emulator runs locally with no AWS account, and the SDKs, the CLI and infrastructure-as-code tools reach it through environment variables. Assume AWS's `aws-emulator` skill is available to the agent. It covers installing and starting the emulator, pointing a project at it, fixing connection errors and checking whether a project is expected to work on it. So the prompt names that skill and never spells those steps out.

- **Check its state on the day.** It is released several times a day, and coverage differs widely between services. There is no single compatibility matrix. Look in three places: the per-service fidelity scores published with each release (https://github.com/aws/aws-emulator/releases), the tests per operation in `manifest.jsonl` of https://github.com/aws/aws-emulator-evaluation-suite, and the known gaps under `issues/things-that-do-not-work/` in the emulator repo. Put what you found for the feature's operations in the prompt.
- **Have the agent check again.** It runs the `aws-emulator` skill's project check against the release it actually installs, and records that release in the PR.
- **Grant the install in advance.** The `aws-emulator` skill asks before it runs `sudo` or writes outside its working folders, and nobody is there to answer. The prompt says the agent may install and start the emulator in its sandbox without asking.
- **Deploying the stack to the emulator is worth trying, not assuming.** Support for CDK and CloudFormation varies by service. The agent tries it, and confirms each resource by describing or invoking it, since a stack reported complete is not proof. Where a gap blocks the deploy, it creates those resources through SDK calls in test setup and reports the gap.
- **Know what it never shows.** IAM and resource policies aren't evaluated the way AWS does, state is gone when it stops, an unimplemented operation returns 501, and real timing, load, account and Region boundaries aren't there. These go under "Not proven" and "After deploy".
- **If it still can't be started**, the agent doesn't stop. It tests against stubs and says so under "Not proven".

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
  Where this prompt is silent, read the docs, the source and the release
  notes, or search the web. Decide, and note it under "Decisions" with the
  link. An experiment is fine when you can run it yourself, here.
- If something fails the same way twice, don't try a third time. Look up
  the error in the tool's current docs, release notes and issue tracker
  first, and note the link if it changed your approach.
- If the code contradicts this prompt, the code wins. Make the smallest
  deviation that keeps the goal, and list it under "Decisions".
- You can read from AWS, but you can't deploy or write to it. Prove new AWS
  behaviour against the AWS Emulator, using your aws-emulator skill to install, start and connect it.
  You may do that in your sandbox without asking. Run the skill's project
  check for the operations you use. Where the emulator has a gap or returns
  501, test that part against a stub and list it under "Not proven".
- If one step is blocked, skip it, finish the rest, and report it. Stop only
  on the condition named in step 1.

Versions
- This prompt was written against <tool and library versions>, checked on
  <date>. Before you start, look up the latest stable release of each, and
  of anything you add.
- Use the latest that fits <the runtime and the repo's other pins>. Read
  that version's docs, not what you remember of an older one.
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
   - <Question>: read <the doc, source or release notes to start from>,
     decide, and cite the link under "Decisions".
   - <Question that needs a measurement>: <a check you can run yourself: a
     read-only query on production data, a call against the emulator, a
     sample of 50 from a public API>. Report the numbers.
   - Whatever stays open: take <the default>, keep it behind one seam, and
     list it under "Open questions" with the links you found.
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
     Versions: what you used, including the emulator release, and what you
       upgraded.
     Decisions: what you decided where this prompt was silent or wrong, with
       the source link for each.
     Open questions: what you couldn't settle, the links you found, and what
       would settle it.
     Not proven: what the emulator or your access couldn't show.
     After deploy: what I should check once it is live.
     Next: <what was left out of scope>.
```

### Scale it to the feature

The skeleton fits a substantial feature. Cut what a smaller one doesn't need:

- **Always keep:** the goal, how to work, versions, the build steps, and tests and finish.
- **How to work:** drop a line the repo's agent instructions already cover, and the AWS line when the feature touches no AWS.
- **Later work:** omit this when nothing depends on the feature. Never invent later work to fill the section.
- **Open questions step:** omit this when you settled everything during grounding and the feature relies on no data or external API whose state is in doubt. Then "How to work" names no stop condition.
- **Wire it in:** include this only if the project has such places and the feature affects them.
- **No design doc:** take later work from the user, the roadmap or open issues, and point the opening line at the source files alone.

## 6. Rules for the content

### Keep the agent moving

- **Answer the questions in advance.** Every decision the agent could stall on gets an answer or a default in the prompt, with the reason, so the agent can judge the cases you didn't foresee. Phrases like "confirm with me" or "check with the user" don't belong in the prompt.
- **Open questions go to research first.** Documentation, source code, release notes and web search settle most of them. Say where to start reading. The agent decides and cites the link.
- **Research is the way out of a failure too.** An agent looks things up readily for a decision, and less readily for an error it thinks one more retry will fix. Give it the trigger: the same failure twice means reading before a third attempt. Name where to read for this feature's tools (docs, release notes, issue tracker). For a fast-moving tool, what the agent recalls is older than the tool.
- **Spikes only where the agent can run them alone.** A read-only query on production data, a call against the emulator, a check on a fixture or a sample from a public API is fine. A spike that needs a deployment, a credential the agent doesn't have, or the user in any way is not: replace it with research, or with a default.
- **What stays open gets a default and a link.** The agent takes the default you named, keeps it behind one seam so changing it is cheap, and lists the question in the PR with the sources it found and what would settle it.
- **Stop only for what invalidates the plan.** Name that condition, one or two at most, in step 1. Anything smaller is a decision to make and record, or a step to skip and report. A stopped run still ends in a draft PR with the numbers and the reason.
- **Never ask for what the agent can't do.** No deploy steps, no console steps, no "verify in production". What only the user can do goes under "After deploy" in the PR.
- **One prompt, one reviewable PR.** If an open question's answer would change the design, or foundation plus visible feature is more than one review, split it. Write the first prompt and say in the reply what the second will cover.

### Get the right thing built

- **Name the later work.** List the later features that will build on this, and what each needs from it. This is the single best guard against a too-narrow implementation. Turn each need into a concrete design constraint.
- **Check before building.** When the plan depends on data or an API, step 1 settles it and reports numbers: whether an operation is supported, whether an endpoint is alive, match rates on a sample of 50.
- **Work against the latest suitable versions.** Both you and the agent check before the work, because releases land between your check and its run. Suitable means the latest stable release that fits the runtime and the repo's other pins: no pre-releases, and no library that needs a tool version not yet published. New dependencies start there. Say how far the agent may move existing pins, so a feature PR doesn't turn into an upgrade PR.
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
  - UI: screenshots of named states.
- **Ask for what wasn't proven.** A 501 from the emulator, a known fidelity gap, permissions, behaviour only a deployment shows: the agent lists these, and they become the user's checks after deploy.

## 7. The reply around the prompt

- Before the prompt: one short paragraph on what to build and why, plus any corrections from fact-checking.
- After the prompt: one or two sentences on what to look at first in the PR, and what it will tell the user (e.g. "if the top results are all the most popular items, the ranking needs damping by popularity").
- Add a Sources list when anything was looked up.
- No recap of the prompt, and no long preamble.
