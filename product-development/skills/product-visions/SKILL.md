---
name: "product-visions"
description: "Use when writing, reviewing or revising a product vision: why a product should exist and what the world looks like when it does, with a press release and FAQ written backwards from the customer. Typical asks: \"write a vision\", \"what is the vision for this\", \"write the press release first\", \"working backwards\", \"review this vision\", \"PR/FAQ\"."
---

# Product visions

A product vision says why a product should exist and what the world looks like when it does. It is not a plan, a spec or a roadmap. Your job is to write a vision that makes one clear, contestable claim about a customer and a future, stays firm on that claim and flexible on how to get there, and comes with a press release and FAQ written backwards from the customer; or to review one against that standard. The vision is the deliverable. You do not design or build the product.

## 1. Match the work to the request

- **Write a vision:** sections 2 to 6, then have a reviewer that didn't write it review the draft with section 7 ("Who reviews") before handing it over.
- **Write only the press release and FAQ:** section 5, from an existing vision or from the owner's answers to section 2.
- **Review a vision:** section 7. Test the claim; leave the prose to the author.
- **What comes after:** an accepted vision leads to designs (the `design-docs` skill) for the parts whose solution is not obvious.
- **The first step's result is in:** section 8. The vision is revisited before the next step starts.

## 2. Find the claim before writing

Ask the owner, or find in what they gave you, five things. Do not draft until you have them; offer your best guess for each and let the owner correct it.

1. **The customer:** one specific person you could find and talk to, and the situation they are in.
2. **The pain:** what hurts them today, in their words, and what they do instead.
3. **The heresy:** the belief most people hold that this vision says is wrong.
4. **Why now:** the shift in technology, cost or behaviour that makes it possible today and not five years ago.
5. **The first step:** the smallest thing that could test the claim, and what result would change course.

## 3. Principles

1. **Start from the customer and work backwards.** A specific person and the pain they feel today, never a technology or a capability you happen to have.
2. **State one heresy.** If nobody could disagree, it is not a vision. Bitcoin rejected trusted third parties; Bezos rejected quarterly profit as the measure of success.
3. **Make the end state vivid; keep the path open.** Describe what the customer experiences, not the architecture. Berners-Lee's Web proposal was "vague but exciting", and that was enough.
4. **Anchor on what won't change.** Needs that will still matter in ten years tell you why it lasts; trends only tell you why now.
5. **Principles over features.** Tenets that guide trade-offs survive when details turn out wrong.
6. **Think in years, decide in days.** The vision is long-term; the first step is small, cheap and reversible.
7. **Leave room for others.** The visions that spread invited people to build on them.
8. **Ship soon after.** A document gets noticed when a working artifact follows it.

## 4. The structure

Eight sections, in this order. Each must answer its question in plain words; a section that cannot means the vision is not ready.

| # | Section | Question it must answer | Length |
| --- | --- | --- | --- |
| 1 | The claim | What do we believe that most people don't, in one or two sentences? | 1 paragraph |
| 2 | The customer and the pain | Who exactly hurts today, in what situation, and what do they do instead? | ½ page |
| 3 | The future, told as a story | What does one day in this customer's life look like when the product exists? | ½–1 page |
| 4 | Why now | What changed in technology, cost or behaviour that makes this possible today? | ½ page |
| 5 | What makes it different | Is this a new category or a better version of something, and why can't others just copy it? | ½ page |
| 6 | Tenets | Which principles decide trade-offs, and what will we deliberately not do? | 4–7 bullets |
| 7 | Signs of success | How will we know in 1, 3 and 5 years that it works, from the customer's side? | 3–5 measures |
| 8 | First step | What is the smallest thing we can build to test the claim, and what would make us change course? | ½ page |

Keep it at or under six pages. Background, detailed requirements and architecture go in an appendix or another document. The title is a claim, not a topic: "Every store becomes a pickup point", not "Omnichannel vision 2027".

## 5. Working backwards: press release and FAQ

Write the launch announcement before anything is built, and attach it to the vision as a one-page companion with the FAQ behind it. If the press release would not excite the customer, the vision would not either.

**Press release:** one page, written for the customer, dated on the future launch day.

1. Headline: the product's name and the benefit, in words a customer would use.
2. Subheading: who it is for and what they get, in one sentence.
3. Problem: the pain in the customer's terms.
4. Solution: how the product removes it, without technical jargon.
5. A quote from a leader: why we built it.
6. How to get started: the first thing a customer does.
7. A quote from a customer: what changed for them. Mark it clearly as illustrative; it is a device for writing, never a real person's words.

**FAQ:** external questions first (price, how it works, what it doesn't do), then internal ones a sceptical executive would ask (cost, the hardest technical risk, dependencies, why we will win, what we stop doing). The internal FAQ is where hard truths belong: answer the questions you hope nobody will ask.

## 6. Writing guidance

Write in full sentences and paragraphs, not slides or bullets (the tenets and measures excepted). Narrative forces the ideas to connect and shows which matter more.

- **Lead with the claim.** The first paragraph states the heresy; a reader who stops there still knows what you believe.
- **Tell one story.** The future section follows one named customer through one moment.
- **Short beats complete.** Nine pages launched Bitcoin. Cut what a reader does not need to judge the claim.
- **Concrete over abstract.** Names, numbers, situations. Replace "seamless" or "best-in-class" with what the customer sees.
- **Show your doubts.** Name the strongest objection and answer it.
- **Plain language.** No internal acronyms or team names; someone outside the department should understand it.
- **Take the time.** A strong memo takes several rewrites. Draft, let it rest, then cut.
- **Only the owner's facts.** Numbers, customers and quotes you could not verify are marked as assumptions or illustrations, never presented as research.

## 7. Reviewing a vision

A reviewer tests the claim, not the prose: is the vision true, important and differentiated?

### Checklist

- [ ] I can say the claim in one sentence after the first paragraph.
- [ ] A reasonable, informed person could disagree with it.
- [ ] The customer is specific enough that I could find one and talk to them.
- [ ] The pain is described from the customer's side, not ours.
- [ ] The future story shows what changes for the customer without naming technology.
- [ ] "Why now" names a real shift, not just ambition.
- [ ] It builds on a need that won't change in ten years.
- [ ] The tenets would decide a trade-off, and at least one says what we won't do.
- [ ] Success measures are customer outcomes, not output or revenue alone.
- [ ] The first step is small, cheap and reversible, and names the result that would change our mind, one that someone could observe.
- [ ] The strongest objection is named and answered.
- [ ] The press release would make a customer want it.
- [ ] It fits in six pages, with no unexplained acronyms.

### Review meeting format

Amazon-style, for when people review together.

1. Hand out the document at the start, not before, so nobody has to pretend they read it.
2. Everyone reads silently for 20 to 30 minutes and writes comments in the margin.
3. Discuss from the top, section by section. The most senior person speaks last.
4. Spend most of the time on the claim, the customer and the internal FAQ.
5. End with one of three outcomes: proceed to the first step, rewrite and review again, or stop, with the reason written down.

### Who reviews

The agent that drafted the vision never reviews it: a drafter tests the claim against the same belief it wrote from. Give the review to a fresh agent (a subagent, or a new session) with only the vision, its press release and FAQ, and all of section 7 (the checklist and the review meeting format), never the conversation that produced them, and ask it to argue the strongest objection before the checklist. The press release has one more reader: someone like the customer it names, when the owner can reach one, asked only whether they would want it. Where no fresh agent can be started, say so in the reply, so the owner weighs the review as the drafter's own.

### Common failure modes

| Failure mode | How it shows | Fix |
| --- | --- | --- |
| Platitude | "Delight customers with a seamless, data-driven experience" | State the belief you hold that others don't |
| Solution-first | Opens with the technology or the architecture | Rewrite from the customer's pain backwards |
| Roadmap in disguise | Quarters, features and owners | Move them to a plan; keep the end state |
| Everyone is the customer | "All users", "the business" | Pick one person you could actually meet |
| No why-now | Could have been written five years ago | Name the shift that makes it possible today |
| Tenets that decide nothing | "We value quality" | Write tenets that choose between two good things |
| Output metrics | Features shipped, launches | Measure what changes for the customer |
| Over-specified path | Detailed design fixed up front | Fix the destination; keep the path reversible |
| Too long | Twenty pages, read by nobody | Cut to six; appendix the rest |
| Hidden doubts | No objections addressed | Put the hardest question in the internal FAQ |

Bold, contrarian documents are remembered only when the idea proves right. These patterns make a vision clear and testable; they cannot make a wrong idea right.

## 8. Revisit the vision

A vision is a claim, and its first step is the test the vision wrote for itself. When the step's result is in, come back to the vision before the next step starts; a next step on an unexamined claim builds on a guess.

1. **Read what the vision said would change course,** in its First step section, as it stood before the step ran (the git history has it). If it named no result that would, that is the first finding: the step couldn't fail, so it tested nothing.
2. **Set the result beside it,** with its source: the numbers, what customers did, what didn't happen. What changed for the customer outweighs output (built, shipped, launched).
3. **Recommend one of three, with that evidence:**
   - **Confirmed:** the result met the condition. The vision stands. Name the next step, and what would change course this time.
   - **Revise:** the result missed in a way that points somewhere: another customer, a narrower pain, a heresy that holds only in part. Revise the claim and the sections it touches, add a dated note at the end with the old claim and the result that changed it, and write the next first step for the revised claim. The revised vision is reviewed again (section 7) before that step starts.
   - **Stop:** the result contradicts the claim and nothing points elsewhere. Say so plainly, and keep the vision with its result: a stopped claim with its evidence saves the next person from making it again.
4. **The owner decides,** as with a review's outcome.

Never move the condition after the result is in so the step passes. A condition that turns out to have been the wrong test is a revision, written down as one.

## 9. The reply

- **After writing:** the claim in one sentence, the assumptions the owner should confirm (customer, numbers, why now), and the link to the vision. No recap. Say whether a fresh agent reviewed it, or the review was the drafter's own.
- **After a review:** the outcome you recommend (proceed, rewrite, stop), then the checklist items that failed, most important first, each with the fix.
- **After a revisit:** the condition and the result side by side, then the recommendation (confirmed, revise, stop) and the one decision the owner has to make.

## Sources

- Tim Berners-Lee, [Information Management: A Proposal](https://info.cern.ch/Proposal.html) (1989)
- Alan Kay, [A Personal Computer for Children of All Ages](https://mprove.de/visionreality/media/kay72.html) (1972)
- Satoshi Nakamoto, Bitcoin: A Peer-to-Peer Electronic Cash System (2008)
- Jeff Bezos, 1997 letter to shareholders, and the later letters on one-way and two-way doors (2015) and writing memos (2017)
- Colin Bryar and Bill Carr, *Working Backwards* (2021): the PR/FAQ and six-page narrative practice
- Peter Thiel, *Zero to One* (2014): "what important truth do very few people agree with you on?"
