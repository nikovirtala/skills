---
name: "design-agent-prompts"
description: "Use when choosing the next piece of design work for a project with a UI (visual direction, tokens, palette, type, components, page anatomy, navigation, motion, accessibility) and writing the prompt to hand it to an autonomous coding agent (Kiro, Claude Code or similar), when writing that prompt for work already chosen, or when revising such a prompt. Typical asks: \"redesign this\", \"what should we design next\", \"write the prompt for the design agent\", \"make it feel less boring\"."
---

# Design prompts for coding agents

The user hands your prompt to an autonomous coding agent that changes the UI of their repo with nobody watching. Your job is to make that agent build the right look and structure, in slices the owner can review, and prove it with evidence the owner can judge. The prompt is the deliverable. You do not implement the design.

This skill builds on `coding-agent-feature-prompts`, called "the feature skill" below. Use that skill for grounding, versions, the agent's situation (unattended, AWS read access, emulator), the "How to work" block, scope, and the reply around the prompt. This one adds only what design work changes.

## 1. Match the work to the request

- **Whole redesign or new direction:** follow sections 2 to 7. Expect a roadmap of small PRs, and write the prompt for the first.
- **One slice already chosen:** skip section 4. Check what the spec and earlier PRs already fixed.
- **Taste feedback ("boring", "dirty", "muted"):** do section 5 first, then re-render. Don't re-prompt on the adjective.
- **Revise a prompt:** return the whole prompt rewritten, as in the feature skill.

## 2. Ground yourself

Do the grounding steps of the feature skill, plus:

- Open the running app with real data, at desktop and phone width. Read the tokens, type and colour rules, and the repeated units (entity pages, cards, tables) in code.
- Find the spec, if one exists, and where the code has drifted from it.
- Check the licences and naming or attribution rules of third-party data and images the design shows.

## 3. The spec comes first

- **The first PR is docs only:** the design spec (vision, principles, tokens, decisions, roadmap), a design SKILL.md (tokens, type rules, colour rules, motion rules, accessibility checklist) and a recipe SKILL.md for each repeated unit, such as an entity page. Later PRs follow and update them. Spec drift the agent finds in code is fixed in the same PR.
- **Roadmap of small PRs, one coherent slice each.** If a slice is too big for one review, the agent splits it and reports what remains under "Next".
- **Tribute, brand and delight details** are small, tasteful items, listed in the spec, each tied to one PR.

## 4. Choose the next slice

- Order by dependency: tokens and type before components, components before pages, pages before motion.
- Give ONE recommendation with 2 or 3 sentences of why. Include the first slice's visible win so the owner can judge the direction early.

## 5. Decide taste by rendering

- **Ask the owner only what only they can answer,** early: external image sources, serif or not and which, attribution intent. Offer 2 or 3 named, concrete options and a recommendation. Everything else gets a default, recorded in the PR as a "decision to confirm" in its own commit, so it reverts cleanly.
- **Render, don't describe.** The agent builds the real app with real data, applies each variant as a token override in a scratch worktree (never on the PR branch), and screenshots named views at fixed viewports (e.g. 1440x900 and 390 px wide, deviceScaleFactor 1, after a data-ready signal). It makes labelled contact sheets, baseline first, and publishes them where the owner can see them. If the PR tooling can't attach images, use a scratch branch with direct links, and delete it after the choice.
- **Iterate in rounds.** Each round changes several levers per variant and reports which lever did what. Set a budget (e.g. 3 design rounds) and end with the owner's pick.
- **Turn vague feedback into mechanisms before re-rendering:**
  - "Muted, diminished": low chroma or lightness, no luminous accent. Raise chroma on the one accent and lighten the key surfaces.
  - "Dirty, muddy": tinted (brownish) surfaces under a warm accent, low-lightness yellows reading olive, dim states made by lowering lightness, gamut clipping shifting hue. Use neutral or complementary surfaces, hue-shifting sequential ramps (no single-hue yellow ramp), dim by blending toward the surface, and compute colours inside the display gamut (sRGB base, wide gamut only as an override).
  - "Boring, tool-ish": missing type contrast, imagery, and a point of view. Change scale, one display face, and the imagery before adding decoration.
  - One accent, with explicit, listed exceptions.

## 6. Write the prompt: structure

Use the feature skill's skeleton, with these changes. Keep "How to work" and "Versions" from it. Replace the numbered steps and the finish like this:

```text
Before you start, re-read <the design SKILL.md and recipe, or the tokens
file> and <the components and views this touches>.

Goal
<One paragraph: what the owner sees and feels, and the direction in words
and one reference.>

Decisions already made
- <Choice, with the reason. Defaults marked "to confirm".>

1. Spec and baseline
   - Update <spec files> first. Fix drift between spec and code here.
   - Screenshot the baseline of <named views> at <viewports>.

2..n. <Build steps: tokens, then components, then views. Name the files.
   Say what to reuse.>

Rendering rounds (only when taste is open)
   - <Variants and levers>, <number> rounds, contact sheets with the
     baseline first. Stop at the owner's pick.

Verify
   - Build and test in dev mode AND production mode.
   - Open every screenshot, including after the last fix. List any you
     did not view.
   - Measure: <contrast, layout shift, requests, font sizes, gamut>.
   - Review your own diff <n> times, fix, and say what each pass found.
   - Have the final state approved before the PR is final.

Last. Open a PR. In the description, give:
     Screenshots: before and after of <named states>.
     Measurements: <tables below>.
     Decisions to confirm: <each default, its commit>.
     Not verified: what you could not view or run, and why.
     Owner to check: <devices, playback, login, screen readers>.
     Next: <the remaining slices>.
```

### Scale it to the work

- **Always keep:** goal, decisions, spec step, verify, and the PR description.
- **Drop rendering rounds** when the spec already fixed the look.
- **Docs-only spec PR:** no build steps and no measurements. Evidence is the spec itself and a baseline sheet.
- **Token or palette change:** the measurement tables matter most. Add a sweep test.
- **Motion or navigation slice:** keep the motion and interaction rules below.

## 7. Rules for the content

### Get it designed right

- **Every visible mark links to its entity** (name, bar, cell, dot, stat).
- **One page anatomy per entity type,** with a "go deeper" rail and a "where next".
- **No dead ends.** Every empty, missing-data, not-found and error state offers a way forward, and missing data is stated honestly, never faked.
- **Remote content** (e.g. cover art) loads progressively with a generated fallback, lazily, only in the viewport, with cached negative results and minimal privacy exposure (no-referrer, an off switch).
- **Type:** name the fallback for scripts the display font subset can't draw. State the font file sizes.
- **Generated visuals** (colour from data, placeholders, ramps) are pure, unit-tested functions with deterministic seeds.
- **Motion:** small effects with exact numbers (durations, degrees). Hover effects only for a pointer. ONE reduced-motion block disables all of them. The final value is always exposed to assistive tech (count-ups). View transitions never block navigation and fall back instantly. Prefetch respects Save-Data, slow connections and touch.

### Make it provable

- **Measure, don't eyeball:**
  - WCAG contrast for every text and surface pair, and for text on the accent (pick dark or light text by measurement).
  - A contrast sweep across hues for generated colours.
  - Layout shift per view and viewport, with a target (e.g. under 0.05).
  - Request counts for remote images, font file sizes, gamut checks.
- **Check dev and production builds.** A dev build can differ (React StrictMode runs effects twice, which left a count-up at 0 while the production build passed).
- **Look at the screenshots.** Agents claim "looks fine" without opening them. Require viewing each one, again after the last fix, and a list of what wasn't viewed.
- **Name sandbox limits.** Missing CJK fonts render as boxes. That is a sandbox gap, not a bug and not a pass.
- **What the agent can't see goes under "Owner to check":** real devices, third-party playback or login, wide-gamut displays, screen readers.
- **Evidence in the PR:**
  - Before and after screenshots of named states: full data, each missing-data state, empty, error, long text, non-Latin text, mobile.
  - A contrast table and a layout-shift table.
  - A token table with oklch and hex values and an in-gamut flag.

## 8. The reply around the prompt

As in the feature skill. Before the prompt: what to design next and why. After it: what to look at first in the PR (open the contact sheet and the not-verified list before the diff).
