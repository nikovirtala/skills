---
name: "documentation"
description: "Use when writing, reviewing or improving documentation pages (tutorials, how-to guides, reference, explanation) for a system, in the repository as docs-as-code, resting on and citing its ADRs, designs and issues. Typical asks: \"document this\", \"write the docs\", \"write a how-to\", \"write a tutorial\", \"review the docs\", \"improve this page\", \"what should we document next\"."
---

# Documentation

Documentation helps someone learn a system, get a task done in it, look up a fact about it, or understand why it is the way it is. It is not a record of decisions, a design or a plan: those live in ADRs, designs and issues, and documentation explains and cites them. Your job is to make the single next improvement to the documentation, in the right kind of page, accurate against the records it rests on; or to review a page against that standard.

## 1. Match the work to the request

- **Write or improve a page:** pick its kind (section 3), work in the cycle (section 4), write it in the voice of its kind (section 5), then check it with section 6.
- **"Document this" with no page named:** find the reader and the need first. One page of one kind is the usual answer, not a set of headings.
- **Review a page:** section 6. Test it against its reader's need and against the records; leave the wording to the author.
- **What to write next:** mine the questions people ask (section 4) and pick the one the docs could have answered.

## 2. Principles

1. **Start from the reader's need, not the product's structure.** Someone opening a page is learning, working, looking something up or trying to understand, and each needs a different page.
2. **One page, one kind.** Every page is a tutorial, a how-to guide, reference or explanation, never a blend. Mixing them is the most common reason documentation fails its reader.
3. **Records decide; documentation explains.** A page never holds a decision, requirement or plan of its own. It explains what the ADRs, designs and issues say, and cites them. If you find a decision with no record behind it, propose the record (the `adr` skill where the repository uses it) rather than writing it into the page.
4. **Cite what you rest on.** Every page ends with the records and files behind it, so a reader can check it and a change to a record finds the page it affects.
5. **Accurate first, then good.** Accurate, complete, consistent and precise is the floor; flow and anticipating the reader come after.
6. **Grow it; don't plan it.** Improve what is in front of you, one small step at a time, and publish each step. Structure emerges from well-formed pages, not from an outline drawn up front.
7. **Never finished, always complete.** At every stage the documentation is useful and sound for what it covers.
8. **Docs are code.** Documentation lives in the repository, in plain text, changes through pull requests and is checked in CI.

## 3. The four kinds of page

Pick the kind before writing a word. A page that cannot answer its question is not ready, or it is two pages.

| Kind | The reader | Question it must answer | Title form | Typical length |
| --- | --- | --- | --- | --- |
| Tutorial | A newcomer, learning by doing | Can I get something working, start to finish, and come away confident? | What they will make: "Your first decision log" | 1–3 pages |
| How-to guide | A practitioner with a goal | What are the steps to get this specific thing done? | The task: "How to supersede a decision" | ½–1 page |
| Reference | Someone at work, looking up a fact | What exactly is this, and how does it behave? | The thing: "The event envelope" | As long as the thing |
| Explanation | Someone stepping back to understand | Why is it this way, and how does it fit together? | The topic, as if after "About": "Why status never lives in a file" | 1–2 pages |

The kinds sit on two axes: tutorials and how-to guides are about **doing**, reference and explanation about **knowing**; tutorials and explanation serve **learning**, how-to guides and reference serve **working**.

**The home page** is organised by kind. Within a kind, order pages the way readers look for them: tutorials in learning order, how-to guides by task, reference by the structure of the system, explanation by topic.

**Documentation does not contain** decisions, requirements or plans of its own (link the ADR, design or issue), status that changes (the tools compute it; never write it down), or text copied from a record (link it; copies go stale).

## 4. Working method: one step at a time

**The compass.** When a page, a section or a sentence feels wrong, ask two questions: does it inform *doing* or *knowing*, and does it serve someone *learning* or someone *working*? The answers name the kind it belongs to.

### The cycle

1. **Pick something.** The page, section or paragraph in front of you. Don't hunt for the worst problem or start a rewrite.
2. **Name its reader.** Who opens this, and which of the four needs brings them here? Write their question as the first line of your draft.
3. **Assess it.** Run it through the compass and the checklist in section 6. Read the records it rests on and check it against them at this commit.
4. **Decide one improvement.** Move explanation out of a how-to guide, add a missing step, correct a fact, cite a record.
5. **Make it and publish it.** One small pull request. A better page today beats a perfect section next month.
6. **Repeat.** Structure appears as pages improve: a how-to guide outgrows its section, an explanation pulls three pages together.

**Do not create empty sections.** A Tutorials heading with nothing under it promises what isn't there. A section appears with its first page.

| Method | Use it when | Example |
| --- | --- | --- |
| Follow it yourself, from scratch | Writing or reviewing a tutorial or how-to guide | Running every step in a fresh clone, copying commands from the page |
| Read the records first | Explaining a decision or a design | Reading the ADR's context and consequences before explaining it |
| Write the reader's question down | Starting any page | "How do I undo an accepted decision?" as the first line of a draft |
| Watch someone use it | A page people keep asking about | A new team member follows the tutorial while you stay silent |
| Mine the questions people ask | Deciding what to write next | Questions in chats, issues and reviews the docs could have answered |
| Generate what can be generated | Reference that mirrors code or config | Command flags and config keys produced from the source, then explained |
| Play the reader | Before review | A fresh agent that has never seen the tool follows the guide and reports where it got stuck |

## 5. Writing guidance, kind by kind

Write a page in the voice of its kind, and send anything else to the page it belongs on, with a link.

### Tutorials: the author carries the burden

- Say at the start what the reader will have made by the end, not what they will learn.
- Make every step produce something visible, and show what they should see: the output, the file, the state.
- Point out what to notice, and warn about the mistake most people make at that step.
- Stay on one path. Leave out alternatives; link to how-to guides for those.
- Keep explanation to a sentence and a link.
- Make it work every time: follow it in a fresh environment before every release.

### How-to guides: one goal, the shortest route

- Title it with the task, starting with "How to".
- Assume a reader who knows the basics and wants the job done.
- Give steps in the order the work needs them, with conditions where real work branches: "If the decision is still proposed, withdraw it instead."
- Leave out what does not change the outcome. Link to reference for every option and to explanation for why.
- Start and end where the task does, not where the tool does.

### Reference: describe, and only describe

- Mirror the structure of the thing: one page per command, schema or config file, in the order the thing itself uses.
- Use the same pattern on every page of a kind.
- State behaviour, options, defaults, errors and limits, with a short example per item.
- No instructions, no opinions, no history.
- Generate what can be generated from the source; write by hand only what the source cannot say.

### Explanation: the why, with its context

- Name the topic so "About" fits in front of it.
- Connect it to the decisions, designs and alternatives behind it, and cite them.
- Discuss trade-offs and admit perspective: "we chose this over that, because" belongs here.
- Bound it with one why-question. Steps go to a how-to guide; facts go to reference.

### For every kind

- Lead with the point: the first sentence says what the page is for.
- Concrete over abstract: real commands, real file names, real output. Run the commands; never paraphrase their output.
- Plain language: no internal acronyms or team names without explanation.
- Link, do not copy.
- End with a Sources list: the records and files the page rests on.

## 6. Reviewing documentation

A reviewer tests the page against its reader's need and against the records. Run the mechanical checks first (kind and compass, missing or stale sources, broken links, following a tutorial or how-to guide step by step in a clean environment), report them, then the judgement.

### The source check

Principle 4 says a change to a record finds the page it affects. `scripts/check-sources.mjs` in this skill's folder is what finds it:

```sh
node <skill>/scripts/check-sources.mjs docs
```

It refuses a page that cites a decision no longer in force (superseded, deprecated, rejected, withdrawn or obsolete), by link, by number or by id, and names the successor where there is one; and a relative link to a file that doesn't exist. It warns about a page with no Sources section, or Sources that aren't last, and about a heading with nothing under it. It reads decisions' statuses from `adr list --json` (`--decisions`), from the generated `docs/adr/index.md` where the repository has one, or from the status a linked record states itself, and it skips the records' own folders. It exits 1 on an error.

Run it on every page you change, and in CI on every pull request, including the ones that only change a decision: that is the pull request where a page goes stale. A citation of an old decision that the page means (history, or why something changed) stays, with the reason in the sentence; the script can't tell the two apart, so the reviewer answers that finding in the pull request.

### Checklist

- [ ] I can name the page's kind and its reader from the title and first sentence.
- [ ] Every section passes the compass for that kind; nothing belongs on another page.
- [ ] Every fact matches the records and code it cites, at this commit.
- [ ] The page ends with its sources, and none of them is superseded or obsolete (the source check passes).
- [ ] A tutorial or how-to guide works when followed exactly, in a fresh environment.
- [ ] A how-to guide's title names a task, and its steps reach that task's end.
- [ ] Reference follows the same pattern as its siblings and mirrors the thing it describes.
- [ ] Explanation answers one why-question and links to the decisions behind it.
- [ ] It holds no decision, requirement or plan of its own.
- [ ] Commands, names and output are real, not paraphrased.
- [ ] Nothing is copied from a record or another page; it is linked.
- [ ] Someone outside the team could follow it.

### Review format

1. **Agent review first:** the mechanical checks above. The author fixes what they find.
2. **One reader next:** someone who matches the page's reader uses it while you watch where they stop. For a tutorial, a newcomer; for reference, someone at work.
3. **Review by commit:** comments, replies and verdicts go into the pull request, so the discussion stays with the page.
4. **Merge small:** a review ends with merge or one requested change. A page improves over many small pull requests.

### Common failure modes

| Failure mode | How it shows | Fix |
| --- | --- | --- |
| Tutorial that explains | Paragraphs of background between steps | Keep one sentence and a link; move the rest to explanation |
| How-to guide that teaches | Basics a practitioner already knows | Assume competence; link to the tutorial |
| Reference that instructs | "You should usually…" in a command description | Describe only; move advice to a how-to guide |
| Explanation without a question | Wanders from history to setup to flags | Bound it with one why-question |
| Tool-shaped how-to guides | "Using the scope command" | Title by the reader's goal: "How to keep a decision's scope after a rename" |
| Decisions in the docs | "We use per-event files" with no ADR behind it | Record the decision; explain and cite it |
| Uncited claims | A page nobody can check | List the records and files it rests on |
| Silent drift | The page describes last quarter's behaviour | Cite sources, and run the source check in CI, so changes find the page |
| Copied text | A decision's context pasted into a page | Link the record; summarise in a sentence |
| Empty structure | Headings with nothing under them | Add a section when its first page exists |
| The big rewrite | A month-long overhaul, nothing published | One small improvement at a time, published each time |
| Untested steps | A tutorial that fails at step 4 | Follow it from scratch before every release |

The four kinds organise documentation; they do not make it accurate. That still takes knowing the system and checking every fact against the records.

## 7. The reply

- **After writing:** the page's kind and reader in one line, the improvement made, anything you could not verify, and the link to the pull request. Offer the next improvement only if there is a clear one.
- **After a review:** merge, or the one change that matters most, then the other failed checklist items, each with the fix.

## Sources

- Daniele Procida, [Diátaxis](https://diataxis.fr/), its [workflow](https://diataxis.fr/how-to-use-diataxis/) and [quality](https://diataxis.fr/quality/) pages, and the talk *What nobody tells you about documentation* (PyCon Australia, 2017)
- Write the Docs, [Docs as Code](https://www.writethedocs.org/guide/docs-as-code/) and the [Documentation Guide](https://www.writethedocs.org/guide/)
- Andrej Karpathy, [LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f): a wiki an agent compiles and keeps current from raw sources
