---
name: "coding-agent-feature-prompts"
description: "Use when choosing the next feature for a project and writing the implementation prompt to hand to a coding agent, when writing that prompt for a feature already chosen, or when revising such a prompt."
---

# Coding-agent feature prompts

The user runs a coding agent against their repo and asks you to choose the next feature and write the prompt. Your job is to make that agent build the right thing, at the right breadth, and prove it worked with real data. The prompt is the deliverable. You do not implement the feature.

## 1. Match the work to the request

- **Choose a feature and write the prompt:** follow sections 2 to 6.
- **Feature already chosen:** skip section 3. Ground yourself in the code and data the feature touches, and confirm it hasn't already landed.
- **Revise a prompt:** re-check only what the change affects, and drop constraints the change makes moot (e.g. "the agent runs in the cloud" removes local lock concerns). Unless told otherwise, return the whole prompt rewritten, not a patch.

## 2. Ground yourself before recommending anything

- Read the commit history, the open pull requests, the pages or views and the docs. Never recommend a feature that has already landed. Never assume one has landed because a prompt was written.
- Re-read the design doc's candidate list and build order, if there is one, and check which data is actually available in production, not just merged.
- Read the code the feature touches: the extension points (routes, queries, shared libraries, API handlers, data exports) and any seams earlier work left for later features.
- Verify external facts that may have changed (API deprecations, endpoint renames, rate limits, licences) against the primary docs. Cite the sources in the reply.
- If the user pastes a conversation with the agent, check its claims. Correct wrong ones in one or two plain sentences before the prompt (e.g. "the endpoint accepts item IDs only, so collections must be expanded first").
- If you can't reach the repo or the docs, ask for the files you need. If you still have to proceed, mark what you couldn't verify and make checking it part of the prompt's audit step. Never present an unverified assumption as fact.

## 3. Choose the next feature

- Follow the dependency order: what is unblocked by data that exists today?
- Weigh the value to the project's users against effort. Prefer a feature that also lays a foundation the next ones need.
- Give ONE recommendation, with 2 or 3 sentences of why: what it unlocks, and what it reuses. Optionally name one alternative and the situation that favours it.

## 4. Write the prompt: structure

Put it in one plain-text code block, wrapped at about 80 columns, as numbered steps with short sub-bullets. Use this skeleton:

```text
Before you start, re-read <doc, section or planned feature, if any> and
<the specific source files / seams this touches>.

Goal
<One paragraph: what the user sees and does, and the spirit of it.>

Future users, so this isn't built too narrowly
- <Later feature> will need <specific thing>. So <design constraint: pluggable
  source, pure function, shared module, versioned format, policy function
  behind one call site>.
- <Longer-term design, e.g. a backend or continuous process>: <constraints it
  imposes, e.g. append-only cache rows, newest record wins, TTLs, resumable
  under a time limit, logic reusable server-side>.

1. Check the data/API first, and report before building
   - <Concrete audit questions with numbers to report.>
   - If <the condition that would invalidate the plan>, stop and build nothing
     further. Report the numbers and the reason <to me directly, or in a draft
     PR if you are running unattended>.

2..n. <Build steps. Each names concrete tables, columns, routes, files,
   constants, and says what to REUSE ("don't fork X", "extend Y; don't build
   a parallel system").>

n+1. Export / allow-lists / status
   - <New data exported; added to any allow-lists; coverage shown wherever the
     project reports status.>

Last. Tests and finish
   - Unit tests for <each rule, edge case and refusal, by name>.
   - Run <the project's full test suites and builds, by name>.
   - Open a PR. In the description, give <the real-data evidence below>.
```

### Scale it to the feature

The skeleton fits a substantial feature. Cut what a smaller one doesn't need:

- **Always keep:** the goal, the build steps, and tests and finish.
- **Future users:** omit this when no later work depends on the feature. Never invent future users to fill the section.
- **Audit step:** omit this when the feature relies on no data or external API whose state is in doubt.
- **Export step:** include this only if the project has exports, allow-lists or status reporting that the feature affects.
- **No design doc:** take future users from the user, the roadmap or open issues, and point the opening line at the source files alone.

## 5. Rules for the content

- **Name the future users.** List the later features that will build on this work, and what each needs from it. This is the single best guard against a too-narrow implementation. Turn each need into a concrete design constraint.
- **Audit before building.** When the plan depends on data or an API, step 1 checks it, reports numbers, and includes an explicit stop condition. Spikes go here: whether a write operation is permitted, whether an endpoint is alive, match rates on a sample of 50.
- **Make stopping work unattended.** The agent may have nobody to ask mid-run. Say where a stopped run reports, and that it stops there rather than guessing.
- **Be honest about uncertainty.** "Unresolved" beats a guess. Unknown items are shown and counted, never silently dropped. No fuzzy matching where a wrong match poisons later joins. Reconstructed constants (thresholds nobody published) are labelled as inferred and kept tunable in one place.
- **Reuse, don't fork.** Point to the existing component, helper, cache or endpoint style to extend. One definition of a rule (e.g. SQL safety) shared by client and server.
- **Be concrete.** Table and column names, file paths, routes, defaults (length 20, TTL 30 days, batch 100), formulas, and the scoring rule with the reasoning behind it.
- **Safety, privacy, licensing.** Secrets go in a secret store, never in code. Data stays behind the existing access gate. Respect rate limits and User-Agent rules, with no personal email in code. Licensed or scraped data is downloaded by an import command, never committed, and carries visible attribution.
- **Foundation work gets one small visible win**, a sliver of a future feature, so it is proven end to end and isn't pure plumbing.
- **Make the PR description the acceptance test.** Ask for real-data evidence: the top 10 or 20 real results, coverage numbers (also weighted by usage), request counts, durations and cost, screenshots of named states. Pick evidence that would expose failure, not just success.
- **Scope explicitly.** Say what is out of scope now, and that it should be mentioned in the PR as the next step.

## 6. The reply around the prompt

- Before the prompt: one short paragraph on what to build and why, plus any corrections from fact-checking.
- After the prompt: one or two sentences on what to look at first in the PR, and what it will tell the user (e.g. "if the top results are all the most popular items, the ranking needs damping by popularity").
- Add a Sources list when anything was looked up.
- No recap of the prompt, and no long preamble.
