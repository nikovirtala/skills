---
name: "voice-file"
description: "Use when building or updating a voice file, the record of how an author writes that agents read before drafting in the author's name: after a post is published, after the author edits or corrects an agent's draft, when the author states a writing rule, or when they say a draft doesn't sound like them. Typical asks: \"build my voice\", \"update the voice file\", \"learn from my edits\", \"this doesn't sound like me\", \"keep my voice current\"."
---

# Voice file

A voice file records how one author writes, so that any agent drafting in their name sounds like them and not like a model. It lives in the repository that publishes the writing, usually `docs/voice.md`, and the repository's `AGENTS.md` names it. The story-writing skill reads it and lets it win over craft defaults. Your job is to build the file from evidence, keep it current as the author writes and corrects, and never let it drift towards what an agent finds natural.

The file is the author's, not yours. You propose changes through a pull request with the evidence beside each one, and the author decides.

## 1. Match the work to the request

- **Build a new voice file:** sections 2 to 5 and 7.
- **Update after new writing, an edit or a correction:** section 6, then 7.
- **"This doesn't sound like me":** find what the draft did that the file allowed or failed to forbid, and fix the file first (section 6), then the draft. Once the author has edited the draft, count the edits too (section 6, step 6).
- **A rule stated in passing** ("em dashes always get spaces", "no Finnish words in names"): record it now, as a stated rule (section 6).

## 2. Evidence, strongest first

| Tier | Evidence | What it can do |
| --- | --- | --- |
| 1 | A rule the author states about their own writing | Establishes or overrules a trait on its own |
| 2 | The author's edits to an agent's draft: what they cut, added or reworded | Establishes a trait when it recurs, or when one edit is unambiguous |
| 3 | The author's own published writing | Establishes a trait when it recurs across pieces |
| 4 | The author's unpolished messages, notes and chat | Supports a trait; shows the raw rhythm |
| 5 | Text an agent drafted that the author accepted, published under their name or not | Calibration only: never establishes a trait alone |

A published post that an agent drafted is tier 5, except the sentences the author wrote or changed. It is the author's post, but a voice learned from its own output drifts: each round teaches the file the last draft's habits, and the author's fade a little more while every update looks like progress.

The author's edits are the most valuable evidence you will get, because they show the exact distance between an agent's instinct and the author's voice. Look for them in git: an agent's commit that adds or rewrites a piece, followed by the author's commits on the same file (`git log --follow -p <file>`, compare authors), or a draft in a shared document against what was published.

## 3. Gather

- **Published writing,** all of it you can reach in the repository and on the author's public profiles. Note the date of each piece: habits change, and newer writing outweighs older where they differ. Note which ones an agent drafted, from the commit's author or its co-author line.
- **Stated rules,** from the repository's instructions, the author's preferences, review comments and conversations.
- **Edits to drafts,** as in section 2.
- **Unpolished messages,** if you have access to them and the author agrees.
- **Say what you could not reach.** A profile that refused to load is noted in the Sources section, not silently skipped.

Never fetch or keep anything the author didn't write as evidence of their voice: other people's replies, reposts, or a co-author's sections.

## 4. Find the traits

Read for what recurs, and write down each trait with at least one sample.

- **The signature moves:** the turns, openings, closings and devices the author returns to.
- **Registers:** how the voice changes by where it is published (case, formality, length, emoji, links), when the author writes in more than one place.
- **How often:** the rate of the marks that carry the voice, per 1,000 words of the author's own writing. story-writing's `scripts/check-voice.mjs` counts them, if it is available. "Uses em dashes" lets a draft use none; "about 8 per 1,000 words" doesn't.
- **Punctuation and typography:** dashes and their spacing, quotation style, emoji, emphasis, signatures, case rules, and the exceptions to them.
- **Words:** the author's own words and phrases, and the ones they never use or have rejected. A word of their own that they have dropped ("it doesn't sound like me any more") leaves the file altogether: delete it from the words, the samples and the sources, and don't list it as retired, since an agent that reads a word in the voice file is primed to use it.
- **Editing rules:** what to fix and what to keep. A second-language writer's rhythm and idioms are voice; their grammar slips are not.
- **Rules for agents:** what an agent must never do in this voice, such as inventing experiences.

A trait is a description with evidence, not an instruction to sound a certain way. "Ends most pieces with a question to the reader (six of nine posts)" beats "be engaging".

## 5. The file's shape

Keep these sections, in this order, so every agent and every update finds things in the same place:

1. **Title and purpose:** who the voice is, what it applies to, which sources it rests on, and that this skill maintains it.
2. **In one paragraph:** the voice as a whole.
3. **What they reach for:** the signature moves, each with a short example.
4. **Registers:** a table by place of publication.
5. **Punctuation and typography.**
6. **Words:** theirs, and not theirs.
7. **Editing their words.**
8. **When an agent drafts for them.**
9. **Samples:** first **Read in full**, the three to five whole pieces of the author's own writing that an agent reads before every draft, by register, since single lines show the marks but not how a paragraph moves. Then single lines in three groups: their own published writing, their own unpolished words, and agent-drafted lines they accepted. Each sample with its source; quotes exact, typos included.
10. **Not settled yet:** questions for the author, and traits where the evidence conflicts.
11. **Sources:** what the file rests on, what could not be reached, **Covered up to: YYYY-MM-DD**, the date of the newest evidence read, and **Edits per draft** (section 6).

Keep it to what an agent can read before every draft: a few hundred lines at most. When samples pile up, keep the clearest ones.

## 6. Update

1. **Read the file** and its "Covered up to" date.
2. **Gather what is newer:** pieces published since, the author's edits to drafts since, rules stated since.
3. **Classify each finding:**
   - a **fact or one-off fix** (a wrong date, a typo): nothing to record;
   - a **new or stronger trait:** add it, or add the sample to the trait it supports;
   - a **contradiction:** if a stated rule or the author's newer writing contradicts the file, change the file and keep the old line's reason in the pull request, not in the file; if the evidence is mixed, move it to "Not settled yet";
   - a **dropped word:** delete every mention of it (section 4, Words), and say in the pull request what was deleted and why;
   - a **stated rule:** record it as a rule, in the author's words where possible;
   - a **correction that asks for less** of something the author does: record how much less, and where, beside the author's own rate. Corrections mostly subtract, and a file that only collects them drafts a voice with nothing in it.
4. **Never weaken a trait on agent evidence.** An agent's draft that the author left alone does not show that the author's habit has changed.
5. **Never smooth the voice.** If a machine-tell checker flags one of the author's recorded habits, the habit stays.
6. **Measure the drafts.** For each agent draft the author edited since the last update, count how much of it they changed: the lines of the agent's last version of the piece that differ in the published one (`git diff --numstat <agent's last commit> <published commit> -- <file>`, deleted lines over the draft's lines), or the same against a shared document. Add one line per piece to **Edits per draft** in Sources, `2026-11-28 blog/longplay.md: 31 of 120 lines (26%)`, and keep the last five. Beside it, note the marks check-voice finds flattened or inflated in the agent's version.
7. **Read the trend before the next change.** The updates exist to make the next draft need fewer edits, so the share is what tells whether they work. Read it with the marks: few edits and a flattened voice mean that the author let the draft pass, not that it sounded like them. It counts every changed line, including fixes to facts and structure that say nothing about voice, so read it as a signal to look at the edits, not as proof. With fewer than three drafts recorded there is no trend to read yet. If the share isn't falling over three drafts, the file is recording edits without capturing what they have in common: compare the edits of those drafts, find the change the author keeps making, and record that as the trait, or put it under "Not settled yet". Say in the pull request what the trend is.
8. **Move "Covered up to"** to the newest evidence read, and update Sources.

## 7. Privacy

The voice file usually sits in a repository that may become public. Quote unpolished messages only where they concern writing, work or the author's public projects. Leave out health, family details, money and anything else the author has not published themselves, even when it is a perfect sample. If the repository is private, say in the pull request which samples come from private messages, so the author can check them before it ever goes public.

## 8. The reply

Open a pull request against the repository that holds the file. In it, list each change with its tier and evidence ("added: spaced em dashes, a stated rule, 28 Nov"; "moved to Not settled: British or American spelling, posts disagree"), the edits per draft and their trend, the sources you could not reach, and the open questions. In the reply to the author: the pull request link, the one or two changes that matter most, and the open questions.
