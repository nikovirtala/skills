# Plan: plugins — Kiro test checklist

This checklist runs tasks 0.2 (`68w44fz3`) and 0.3 (`gd4ee8cr`) of the [plugins plan](plugins.md) in the Kiro IDE. It answers Q-4 (does Kiro follow symlinked skills in a power), Q-8 (what Kiro does with two installed powers that hold the same skill) and Q-3 (which keywords activate each power), from the [design](../design/plugins.md).

It lives on branch `plugins/0.1-kiro-test`, which is never merged. The branch holds three hand-made powers:

| Power | Folder | Skills, each a symlink to `../../../<skill>` |
| --- | --- | --- |
| storytelling | `powers/storytelling/` | story-writing, voice-file |
| product-development | `powers/product-development/` | product-visions, design-docs, plan-work, documentation, coding-agent-feature-prompts, design-agent-prompts |
| overlap-test | `powers/overlap-test/` | design-agent-prompts |

Each `plugin.json` has version `1.0.0`. storytelling and product-development carry the design's draft keywords; overlap-test has `redesign this` and `make it feel less boring`.

Write what you see under "Note" for each step, with a screenshot, in a comment on the issue the step belongs to.

## Before you start

The nine skills are already installed as user skills in `~/.kiro/skills`, as links to `~/.agents/skills`. If they stay, Kiro loads them whether or not a power works, and the test shows nothing. Move the links aside for the test:

```sh
mkdir -p ~/.kiro/skills-aside
for s in coding-agent-feature-prompts design-agent-prompts design-docs documentation error-logging plan-work product-visions story-writing voice-file; do
  mv ~/.kiro/skills/$s ~/.kiro/skills-aside/
done
```

Put them back when both tasks are done:

```sh
mv ~/.kiro/skills-aside/* ~/.kiro/skills/ && rmdir ~/.kiro/skills-aside
```

Run every chat in a workspace that has no skills and no `AGENTS.md` of its own, so that only a power can supply a skill:

```sh
mkdir -p /tmp/kiro-power-test
```

Open `/tmp/kiro-power-test` in the Kiro IDE. Start a fresh chat for every ask.

Make the local clone used in step 0.2.3:

```sh
git clone -b plugins/0.1-kiro-test https://github.com/nikovirtala/skills /tmp/skills-kiro-test
```

## 0.2 Install the test powers and decide where powers live

Closes Q-4 and Q-8. Comment on issue `68w44fz3`.

### 0.2.1 Install storytelling from the folder URL

In the Powers panel, choose to add a power from a repository URL and enter:

```text
https://github.com/nikovirtala/skills/tree/plugins/0.1-kiro-test/powers/storytelling
```

Note:

- Whether the install succeeds. The branch name has a slash; if Kiro reads `plugins` as the branch and fails, note the error. The fallback branches the design names, `power/<name>`, have a slash too.
- What Kiro shows for the power: name, description, keywords, and whether it shows the version `1.0.0`.
- Which skills Kiro lists for the power, if it lists them.
- What Kiro wrote to disk: `ls -la ~/.kiro/powers/installed` and the storytelling folder inside it. Note whether `skills/story-writing` and `skills/voice-file` are links, copies, empty or missing.

### 0.2.2 Ask for each storytelling skill

In fresh chats, type:

| Ask | Expected skill |
| --- | --- |
| `write the blog post about the new sleeve` | story-writing |
| `update the voice file with my last edits` | voice-file |

Note, for each ask: whether the storytelling power activates, whether the skill loads (Kiro shows the skill it read), and if it does not, any error.

### 0.2.3 Install storytelling from the local clone

Uninstall the storytelling power from step 0.2.1. In the Powers panel, choose "Import power from a folder" and pick:

```text
/tmp/skills-kiro-test/powers/storytelling
```

Repeat the asks of step 0.2.2. Note the same things, and what Kiro wrote to `~/.kiro/powers/installed` this time.

### 0.2.4 If the symlinked skills did not load: install from a branch with copies

Do this step only if step 0.2.2 or 0.2.3 did not load the skills. Push a branch with the skills copied instead of linked:

```sh
cd /tmp/skills-kiro-test
git checkout -b plugins/0.2-kiro-copies
for p in storytelling product-development overlap-test; do
  for l in powers/$p/skills/*; do
    s=$(basename "$l"); rm "$l"; cp -R "$s" "$l"
  done
done
git add -A && git commit -m "test(plugins/0.2): copy the skills into the test powers"
git push -u origin plugins/0.2-kiro-copies
```

Install storytelling from:

```text
https://github.com/nikovirtala/skills/tree/plugins/0.2-kiro-copies/powers/storytelling
```

Repeat the asks of step 0.2.2 and note the same things. Use this branch instead of `plugins/0.1-kiro-test` in the rest of the checklist. Delete the branch when 0.3 is done: `git push origin --delete plugins/0.2-kiro-copies`.

### 0.2.5 Install product-development and overlap-test together

Keep storytelling installed. Install, the same way that worked above (folder URL or local folder):

```text
https://github.com/nikovirtala/skills/tree/plugins/0.1-kiro-test/powers/product-development
https://github.com/nikovirtala/skills/tree/plugins/0.1-kiro-test/powers/overlap-test
```

In fresh chats, type:

| Ask | Activates by keyword |
| --- | --- |
| `redesign this page` | overlap-test |
| `what should we design next for the dashboard` | product-development |
| `write the prompt for the design agent` | neither keyword; tests the skill description alone |

Note, for each ask:

- Which powers activate: one, both or none.
- Whether design-agent-prompts loads, how many times, and from which power, if Kiro shows it.
- Any warning or error about two skills with the same name, in the chat or in the Powers panel.

### 0.2.6 Version and updates

Note:

- Whether Kiro shows each power's version, and where.
- Whether Kiro offers an update, and what it compares. To test it, in `/tmp/skills-kiro-test` change `"version": "1.0.0"` to `"1.0.1"` in `powers/storytelling/plugin.json`, commit, push to `plugins/0.1-kiro-test`, then check for updates in the Powers panel. Note whether Kiro offers the update, shows `1.0.1` after it, or does neither.

### 0.2.7 Decide

Propose the decision with adr: powers on `main` with symlinks (PL-16) if 0.2.2 or 0.2.3 loaded the skills from the folder URL, or a generated branch per power (PL-17) if only 0.2.4 did. If the local clone worked and the folder URL did not, say so in the decision; PL-16 needs the folder URL. Name in the decision what Kiro did with two copies of design-agent-prompts. A person accepts it.

## 0.3 Try each plugin's keywords

Closes Q-3. Comment on issue `gd4ee8cr`. Keep storytelling and product-development installed and uninstall overlap-test, so that only the two plugins compete.

Each keyword gets three asks, each in a fresh chat: (a) the keyword alone, (b) the keyword inside a longer request, (c) the same intent in other words, without the keyword. For each ask, note which power activates: storytelling, product-development, both or none, and which skill loads.

### storytelling

| Keyword | (a) alone | (b) in a longer request | (c) other words |
| --- | --- | --- | --- |
| write the blog post | `write the blog post` | `write the blog post about the new sleeve for the record shelf` | `draft a post for my blog about the sleeve` |
| tell the story of this project | `tell the story of this project` | `tell the story of this project for the team newsletter` | `how did this project come to be, as a story` |
| write a profile | `write a profile` | `write a profile of the woman who runs the record shop` | `I want a portrait piece about a person I interviewed` |
| structure this talk | `structure this talk` | `structure this talk about moving from a mirror to a map` | `help me outline my conference presentation` |
| update the voice file | `update the voice file` | `update the voice file with what I changed in the last post` | `learn how I write from my edits` |
| this doesn't sound like me | `this doesn't sound like me` | `this doesn't sound like me, the intro is too formal` | `the draft isn't in my voice` |

### product-development

| Keyword | (a) alone | (b) in a longer request | (c) other words |
| --- | --- | --- | --- |
| write a vision | `write a vision` | `write a vision for a tool that tracks record releases` | `why should this product exist? write the press release first` |
| write a design doc | `write a design doc` | `write a design doc for caching the release feed` | `design this: how should we cache the release feed` |
| plan the work | `plan the work` | `plan the work for the caching design` | `break the design into issues` |
| write the docs | `write the docs` | `write the docs for the release poller` | `document this` |
| write the prompt for the agent | `write the prompt for the agent` | `write the prompt for the agent to add retries to the poller` | `what should I build next` |
| what should we design next | `what should we design next` | `what should we design next for the dashboard` | `make it feel less boring` |

### Also try

These asks hold no keyword and should activate no power. Note any that do:

- `fix the failing test in tests/skills.test.mjs`
- `what is the weather like`
- `design` (a single word, which Power Builder warns against)
- `story`

### End with the final lists

End the comment with each plugin's final keyword list: five to seven keywords, none in both plugins (PL-8, PL-9), each activating only its own plugin. Replace a keyword that missed its (a) or (b) ask, or that activated the other plugin, with another Typical ask from the same skill's description, and try the replacement the same way.

## When done

Put the user skills back (see "Before you start"), uninstall the test powers, and delete `/tmp/skills-kiro-test` and `/tmp/kiro-power-test`. Report the Q-4 and Q-8 results to the Kiro team, as Gate 0 asks.
