---
name: "design-agent-prompts"
description: "Use when choosing the next piece of design work for a project with a UI (visual direction, tokens, palette, type, components, page anatomy, navigation, motion, accessibility) and writing the prompt to hand it to an autonomous coding agent (Kiro, Claude Code or similar), when writing that prompt for work already chosen, or when revising such a prompt. Typical asks: \"redesign this\", \"what should we design next\", \"write the prompt for the design agent\", \"make it feel less boring\"."
---

# Design prompts for coding agents

The user hands your prompt to an autonomous coding agent that changes the UI of their repo with nobody watching. Your job is to make that agent build the right look and structure, in slices the owner can review, and prove it with evidence the owner can judge. The prompt is the deliverable. You do not implement the design.

## 1. Match the work to the request

- **Whole redesign or new direction:** follow sections 2 to 8. Expect a roadmap of small PRs, and write the prompt for the first.
- **One slice already chosen:** skip section 5. Ground yourself in what the spec and earlier PRs already fixed, and confirm the slice hasn't landed.
- **Taste feedback ("boring", "dirty", "muted"):** do section 6 first, then re-render. Don't re-prompt on the adjective.
- **Revise a prompt:** re-check only what the change affects, and drop constraints the change makes moot. Unless told otherwise, return the whole prompt rewritten, not a patch.
- **A PR fell short of its prompt:** section 11. Taste feedback on a PR that did what it was asked is not a miss: that is section 6.

## 2. Ground yourself before recommending anything

- Read the commit history, the open pull requests, the pages or views and the docs. Never recommend a slice that has already landed. Never assume one has landed because a prompt was written.
- Open the running app with real data, at desktop and phone width. Read the tokens, type and colour rules, and the repeated units (entity pages, cards, tables) in code.
- Find the spec, if one exists, and where the code has drifted from it.
- Read the code the slice touches: shared components, token files, layouts and any seams earlier work left for later slices.
- Read the repo's own agent instructions (AGENTS.md, CLAUDE.md, steering files). What they already tell the agent, the prompt points to and doesn't repeat.
- Check the licences and naming or attribution rules of third-party data and images the design shows.
- Verify external facts that may have changed (font licences, API limits, browser support for CSS features, library deprecations) against the primary docs, on the day. Never write the state of a fast-moving tool from recall.
- Look up the latest stable release of what the repo pins and of anything the slice adds (UI library, font, build tool), and write the prompt against those versions' docs.
- Settle every open question you can by research now, so the prompt carries the decision and its source instead of a question for the agent.
- If the user pastes a conversation with the agent, check its claims. Correct wrong ones in one or two plain sentences before the prompt.
- If you can't reach the repo or the docs, ask for the files you need. If you still have to proceed, mark what you couldn't verify and make checking it part of the prompt's first step. Never present an unverified assumption as fact.

## 3. Know the agent's situation

Unless the user says otherwise, assume:

- **Nothing may depend on the user until the PR.** No answer, approval, credential, deploy or console click arrives mid-run.
- **It has the repo, the tests and builds, the docs and the web, and it opens a PR.** It can run the app, drive a browser and take screenshots, but it can't see real devices.
- **It can read from AWS but not write.** It can query production data and read logs, so the prompt names where real data for the views lives. It can't deploy or change anything.
- **New AWS behaviour is proven against the AWS Emulator,** using its `aws-emulator` skill. The prompt names the skill and doesn't spell out the steps. The emulator doesn't evaluate IAM or resource policies the way AWS does. Most design work touches no AWS, so leave this out then.
- **Deployment stays with the user; what follows is kept as small as it can be.** The prompt never asks the agent to deploy. Whatever a screenshot, a test, a CI job or a measurement can show, the agent proves before the PR is done, reading CI's results and artifacts itself where its own sandbox can't run them. Only what nothing but the owner can do or judge is left to them (real devices, a sign-in only they have, a look only they can approve), each item with the reason no test can show it.
- **In a Kiro cloud session, nothing outlives the command that started it.** Everything a command started is killed when it ends, also with nohup, setsid, disown or tmux, and `/tmp` is emptied (measured on 28 December 2026). An agent that starts a test run, a build or a dev server in the background and waits for it waits for a dead process, which cost three sessions about half an hour each. So the block in the skeleton's "How to work" goes into every prompt and every follow-up that asks for a long run, unless you know the agent runs elsewhere. It is a workaround: issue `5r8hpktr` says when to take it out.

For a project that isn't on AWS, ask the same question: what can the agent run alone that shows the real look and behaviour?

## 4. The spec comes first

- **The first PR is docs only:** the design spec (vision, principles, tokens, decisions, roadmap), a design SKILL.md (tokens, type rules, colour rules, motion rules, accessibility checklist) and a recipe SKILL.md for each repeated unit, such as an entity page. Later PRs follow and update them. Spec drift the agent finds in code is fixed in the same PR.
- **Roadmap of small PRs, one coherent slice each.** If a slice is too big for one review, the agent splits it and reports what remains under "Next".
- **Tribute, brand and delight details** are small, tasteful items, listed in the spec, each tied to one PR.

## 5. Choose the next slice

- Order by dependency: tokens and type before components, components before pages, pages before motion.
- Give ONE recommendation with 2 or 3 sentences of why. Include the first slice's visible win so the owner can judge the direction early.

## 6. Decide taste by rendering

- **Ask the owner only what only they can answer,** early: external image sources, serif or not and which, attribution intent. Offer 2 or 3 named, concrete options and a recommendation. Everything else gets a default, recorded in the PR as a "decision to confirm" in its own commit, so it reverts cleanly.
- **Render, don't describe.** The agent builds the real app with real data, applies each variant as a token override in a scratch worktree (never on the PR branch), and screenshots named views at fixed viewports (e.g. 1440x900 and 390 px wide, deviceScaleFactor 1, after a data-ready signal). It makes labelled contact sheets, baseline first, and publishes them where the owner can see them. If the PR tooling can't attach images, use a scratch branch with direct links, and delete it after the choice.
- **A rule changes in the picture first.** When a design rule changes (where a colour may fill, what focus or selection looks like), the agent changes the design system's preview and the rule's text first, and the owner accepts the picture before any code applies it. A rule written only in prose gets applied where it doesn't fit: "the block in focus is filled" ended up filling a whole map.
- **Iterate in rounds.** Each round changes several levers per variant and reports which lever did what. Set a budget (e.g. 3 design rounds) and end with the owner's pick.
- **Turn vague feedback into mechanisms before re-rendering:**
  - "Muted, diminished": low chroma or lightness, no luminous accent. Raise chroma on the one accent and lighten the key surfaces.
  - "Dirty, muddy": tinted (brownish) surfaces under a warm accent, low-lightness yellows reading olive, dim states made by lowering lightness, gamut clipping shifting hue. Use neutral or complementary surfaces, hue-shifting sequential ramps (no single-hue yellow ramp), dim by blending toward the surface, and compute colours inside the display gamut (sRGB base, wide gamut only as an override).
  - "Boring, tool-ish": missing type contrast, imagery, and a point of view. Change scale, one display face, and the imagery before adding decoration.
  - One accent, with explicit, listed exceptions.

## 7. Write the prompt: structure

Put it in one plain-text code block, wrapped at about 80 columns, as numbered steps with short sub-bullets. Use this skeleton:

```text
Before you start, re-read <the design SKILL.md and recipe, or the tokens
file> and <the components and views this touches>.

Goal
<One paragraph: what the owner sees and feels, and the direction in words
and one reference.>

How to work
- You are running unattended, and nothing may depend on me until the PR.
  Where this prompt is silent or wrong, or something fails twice the same
  way, read the docs, the source and the release notes, or search the web.
  Decide, and note it under "Decisions" with the link. An experiment is
  fine when you can run it yourself, here.
- You can read from AWS, but you can't deploy or write to it. Prove new AWS
  behaviour against the AWS Emulator, using your aws-emulator skill. (Keep
  this line only if the slice touches AWS.)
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
  unless this slice needs it.

Decisions already made
- <Choice, with the reason. Defaults marked "to confirm".>

Later slices that build on this, so it isn't built too narrowly
- <Later slice> will need <specific thing>. So <constraint: a token other
  slices will override, a component with variants, one page anatomy, a
  recipe in the spec>.

1. Spec and baseline
   - Update <spec files> first. Fix drift between spec and code here.
   - Screenshot the baseline of <named views> at <viewports>.
   - If <the condition that would invalidate the plan>, stop and build
     nothing further. Open a draft PR with the evidence and the reason.

2..n. <Build steps: tokens, then components, then views. Name the files.
   Say what to reuse ("don't fork X", "extend Y").>

Rendering rounds (only when taste is open)
   - <Variants and levers>, <number> rounds, contact sheets with the
     baseline first. Stop at the owner's pick.

Verify
   - Build and test in dev mode AND production mode.
   - Open every screenshot, including after the last fix. List any you
     did not view.
   - Measure: <contrast, layout shift, requests, font sizes, gamut>.
   - Review your own diff, fix, and review again until a pass finds
     nothing, at most 3 passes. Say what each pass found, and list what
     the last pass still found if you stopped at 3.
   - Have the final state approved before the PR is final.

Last. Open a PR. In the description, give:
     Screenshots: before and after of <named states>.
     Measurements: <tables below>.
     Decisions: what you decided or couldn't settle, with source links.
     Decisions to confirm: <each default, its commit>.
     Not verified: what you could not view or run, and why.
     Owner to check: only what no screenshot, test or CI job can show
       (<devices, playback, login, screen readers>), each with the reason,
       every step written out in full with what to see. A setting is
       given as commands for me to run, not clicks.
     Next: <the remaining slices and anything left out of scope>.
```

### Scale it to the work

- **Always keep:** goal, how to work, versions, decisions, spec step, verify, and the PR description. How to work keeps the shell block, also in a short prompt, unless you know the agent runs outside a Kiro cloud session.
- **How to work:** drop what the repo's agent instructions already cover, and the AWS line when the slice touches no AWS.
- **Later slices:** omit this when nothing depends on the slice. Never invent later work to fill the section.
- **Stop condition in step 1:** omit it when grounding settled everything. Then "How to work" names no stop condition.
- **Drop rendering rounds** when the spec already fixed the look.
- **Docs-only spec PR:** no build steps and no measurements. Evidence is the spec itself and a baseline sheet.
- **Token or palette change:** the measurement tables matter most. Add a sweep test.
- **Motion or navigation slice:** keep the motion and interaction rules below.

## 8. Rules for the content

### Keep the agent moving

- **Answer the questions in advance.** Every decision the agent could stall on gets an answer or a default in the prompt, with the reason, so the agent can judge the cases you didn't foresee. "Confirm with me" doesn't belong in the prompt. Section 6 covers the few questions only the owner can answer.
- **What's left goes to research, or to an experiment the agent can run alone.** Say where to start reading. A scratch-worktree render, a measurement or a read-only query is fine. Anything that needs a deployment, a credential the agent lacks, or the owner is not. What still stays open gets a default and a link in the PR.
- **Stop only for what invalidates the plan.** Name that condition in step 1. Anything smaller is a decision to record or a step to skip and report. A stopped run still ends in a draft PR with the evidence and the reason.
- **Never ask for what the agent can't do.** No deploy steps, no console steps, no "verify on a real phone". Those go under "Owner to check".
- **One prompt, one reviewable PR.** If the slice is more than one review, split it. Write the first prompt and say in the reply what the second will cover.

### Get the right thing built

- **Name the later work.** List the later slices that will reuse the tokens or the page anatomy, and what each needs. Turn each need into a concrete constraint.
- **Work against the latest suitable versions.** Suitable means the latest stable release that fits the runtime and the repo's other pins. Both you and the agent check, because releases land between your check and its run.
- **Be honest about uncertainty.** "Unresolved" beats a guess. Reconstructed values (a brand colour nobody published, an inferred scale) are labelled as inferred and kept tunable in one place.
- **Reuse, don't fork.** Point to the existing component, token or recipe to extend. One definition of a rule, never a second palette or a parallel component.
- **Be concrete, and only about what you read.** File paths, token names, breakpoints, sizes, durations, and the reason behind each. Name only what you saw in the repo. For the rest, describe what to find and have the agent report it.
- **Safety, privacy, licensing.** Secrets go in a secret store, never in code. Evidence from production goes into the PR without personal data. Licensed or scraped images and data are never committed, and carry visible attribution.
- **Scope explicitly.** Say what is out of scope now, and that it goes under "Next" in the PR.

### Get it designed right

- **Every visible mark links to its entity** (name, bar, cell, dot, stat).
- **One page anatomy per entity type,** with a "go deeper" rail and a "where next".
- **No dead ends.** Every empty, missing-data, not-found and error state offers a way forward, and missing data is stated honestly, never faked.
- **Remote content** (e.g. cover art) loads progressively with a generated fallback, lazily, only in the viewport, with cached negative results and minimal privacy exposure (no-referrer, an off switch).
- **Type:** name the fallback for scripts the display font subset can't draw. State the font file sizes.
- **Rules are allow-lists, checked across the whole app.** A rule about where something may appear (a fill, a strong colour, a ring) names the roles that may carry it, marked in the markup (for example `data-fill="chosen"`), not by class name. Layout rules state what must always hold (the window never scrolls; the footer stays at the bottom). Each becomes one check the e2e harness runs after every test, so every state any spec reaches is checked, not only the component the PR changed. A narrow test of the changed component passes while the same rule breaks elsewhere.
- **Generated visuals** (colour from data, placeholders, ramps) are pure, unit-tested functions with deterministic seeds.
- **Motion:** small effects with exact numbers (durations, degrees). Hover effects only for a pointer. ONE reduced-motion block disables all of them. The final value is always exposed to assistive tech (count-ups). View transitions never block navigation and fall back instantly. Prefetch respects Save-Data, slow connections and touch.

### Make it provable

- **Make the PR description the acceptance test.** Ask for evidence the agent can produce where it runs, and pick evidence that would expose failure, not just success.
- **Measure, don't eyeball:**
  - WCAG contrast for every text and surface pair, and for text on the accent (pick dark or light text by measurement).
  - A contrast sweep across hues for generated colours.
  - Layout shift per view and viewport, with a target (e.g. under 0.05).
  - Request counts for remote images, font file sizes, gamut checks.
- **Check dev and production builds.** A dev build can differ (React StrictMode runs effects twice, which left a count-up at 0 while the production build passed).
- **Look at the screenshots.** Agents claim "looks fine" without opening them. Require viewing each one, again after the last fix, against its design preview where there is one, with a list of what differed and of what wasn't viewed.
- **Prove each app-wide check can fail:** a commit that breaks the rule on purpose fails CI, linked in the PR, then is dropped.
- **Name sandbox limits.** Missing CJK fonts render as boxes. That is a sandbox gap, not a bug and not a pass.
- **Ask for what wasn't proven.** What only a deployment or a third party shows goes under "Not verified". Real devices, third-party playback or login, wide-gamut displays and screen readers go under "Owner to check".
- **Evidence in the PR:**
  - Before and after screenshots of named states: full data, each missing-data state, empty, error, long text, non-Latin text, mobile.
  - A contrast table and a layout-shift table.
  - A token table with oklch and hex values and an in-gamut flag.

## 9. Record the decisions made with the owner

A decision made in conversation, with the owner or on their behalf, is recorded before the work it decides is built, in the repo it governs: an architecture or model decision as a proposed ADR (the repo's adr tool), a design decision in the design spec's Decisions with its date and pull request, standing in the repo's standing. The prompt cites the record, so the agent builds against it rather than against your summary of the chat. The owner accepts the record with the work, or before it. A conversation that ends with decisions only in the chat has left a hole: the next session, the agent and the owner's own tools can't see them.

## 10. Review before the owner

You wrote the prompt, so you can't see what it left out. Before you tell the owner a PR is ready to merge, have it reviewed by a fresh agent that wrote neither the prompt nor the code. The code-review skill does that, and names who approves. Name the previews and the app-wide checks among what the reviewer is given. Launch only as many sessions as you can have reviewed this way.

Where code-review isn't installed, give the PR, the accepted design with its previews, and the prompt to a new subagent or session, without your view of the change, and ask for this check: read the diff, open every screenshot in the PR's screenshot comment against its preview, check that the app-wide checks ran, and write a short review note saying what was looked at and what was found. Where you can't start one, do the check yourself and tell the owner that no fresh agent reviewed the PR. "Ready to merge" comes after that note, never instead of it.

## 11. When a PR falls short

A review that finds the PR short of its goal starts the next change; it doesn't end at the note. What comes back from the author is new code: review what changed, through section 10, before you call it ready. With something still to fix after the third review, stop and ask the owner. Before you write anything, name which of three gaps it was, by evidence: the prompt's line beside the screenshot, the measurement or the diff that missed it.

- **The prompt's gap.** The prompt was silent, ambiguous or wrong where the agent went astray, and the agent's reading was a fair one: a rule written only in prose that the agent applied where it doesn't fit is this kind. Revise the prompt (section 1), and change the design system's preview first when the gap was a rule (section 6). Say in the reply which line changed and why.
- **The agent's gap.** The prompt was clear and the agent didn't follow it: a screenshot it said it viewed shows the rule broken, a measurement it was asked for is missing. Send the session a follow-up turn that quotes the step it missed and names the evidence still owed. A second miss of the same step gets a fresh session, with the prompt revised so that step comes first.
- **The skill's gap.** The same kind of miss has happened before, on another slice or another prompt, so no one prompt is to blame. Fix the prompt in hand, then propose an edit to this skill: one rule, in the section where the next prompt will meet it, with the incident that showed it, the way "the block in focus is filled" and the StrictMode count-up are kept above.

A miss that is none of the three (a font host was down, a browser shipped a regression) is reported as that, and nothing in the prompt or the skill changes. Never call a miss the agent's when the prompt's line could fairly be read the agent's way.

## 12. The reply around the prompt

- Before the prompt: one short paragraph on what to design next and why, plus any corrections from fact-checking.
- After the prompt: one or two sentences on what to look at first in the PR (open the contact sheet and the not-verified list before the diff), and what it will tell the owner.
- Add a Sources list when anything was looked up.
- No recap of the prompt, and no long preamble.
