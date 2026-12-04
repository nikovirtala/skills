# Design document: One plugin per job, built from the skills

Dec 4, 2026 · drafted by Claude for @Niko Virtala

## Context and scope

This design groups the generic skills in this repository into plugins, one per job, each defined once and published both as a Claude plugin and as a Kiro power, so that skills that belong together install together in either client.

The generic skills reach agents in two ways today. Inside a repository, `AGENTS.md` lists the skills that repository uses, with each skill's path here and when to use it, and agents read the skill from GitHub. Outside a repository, the `nikovirtala` Claude plugin installs all nine skills at once, and the `skills` CLI installs them into other agents one at a time. There is no Kiro power, and no way to install only the skills that belong together.

The groups already exist, written by hand. Seven repositories under `github.com/nikovirtala` list a subset of the generic skills in their `AGENTS.md`, and the subsets fall into two groups:

| Repository | Generic skills its `AGENTS.md` lists |
| --- | --- |
| blog | story-writing, voice-file, design-docs, plan-work, documentation, coding-agent-feature-prompts, design-agent-prompts |
| from-mirror-to-map | story-writing, voice-file, design-agent-prompts |
| draft, longplay | design-docs, plan-work, documentation, coding-agent-feature-prompts, design-agent-prompts |
| ark, artifact, kiro-remote | design-docs, plan-work, documentation, coding-agent-feature-prompts |

The two groups are telling true stories (story-writing, voice-file) and building products (design-docs to the agent prompts): the **storytelling** plugin and the **product-development** plugin. product-visions and error-logging appear in no repository's list. product-visions belongs to product-development, because an accepted vision is an input to design, and error-logging stays a standalone skill, in no plugin (decision `9hnrec60`).

Two other kinds of skill exist and stay as they are. The adr and issues tools write their own skill, MCP servers, hooks and permission rules into each repository with `init --setup`, for Claude Code and Kiro ([ark setup design](https://github.com/nikovirtala/ark/blob/main/docs/03-setup-v1.md)). blog, draft and from-mirror-to-map keep skills of their own in `.kiro/skills` with a copy in `.claude/skills`, as blog decision `fqap9v65` sets for the blog; longplay keeps its own only in `.kiro/skills`.

This design covers how a plugin is defined in this repository and how each is published as a Claude plugin and as a Kiro power. It does not change the pointer tables, the tools' setup or the repositories' own skills.

Sources:

- This repository's decisions `8dthtm11` (track decisions with adr and work with issues), `9hnrec60`, `cndemsk5`, `rzqy046d`, `68tc737r`, `a7refkea`, `phhf09wb` and `9rp8rc7v`
- This repository: `README.md`, `.claude-plugin/marketplace.json`, `tests/skills.test.mjs`, each skill's `SKILL.md`
- The `AGENTS.md` of ark, artifact, blog, draft, from-mirror-to-map, kiro-remote and longplay
- blog decisions `4r4r621x` (read the generic skills from nikovirtala/skills instead of copying them) and `fqap9v65` (every recurring blog job is a skill in the blog's repository)
- ark decision `sn05krfv` and the [ark setup design](https://github.com/nikovirtala/ark/blob/main/docs/03-setup-v1.md)
- kiro-remote decision `m58zvahh` (skills through the MCP Skills extension; Kiro does not support it)
- Kiro docs: [Powers](https://kiro.dev/docs/powers/), [Create powers](https://kiro.dev/docs/powers/create/), [Install powers](https://kiro.dev/docs/powers/installation/), [Skills](https://kiro.dev/docs/skills/); [Kiro powers now support Agent Plugins](https://kiro.dev/blog/powers-supports-plugins/); the [Power Builder power](https://github.com/kirodotdev/powers/tree/main/power-builder)
- Claude Code docs: [Create a marketplace](https://code.claude.com/docs/en/plugin-marketplaces), [Plugin manifest reference](https://code.claude.com/docs/en/plugins-reference)
- [Agent Plugins](https://agent-plugins.org/) and the [Agent Skills specification](https://agentskills.io/specification)

## Why a design doc

Three choices are open and depend on each other. A plugin can be published to Claude and to Kiro at once only if the skills keep one home, but Kiro wants a power's skills under `skills/` beside a `plugin.json`, while seven repositories point at `design-docs/SKILL.md` at this repository's root. Kiro installs a power from a repository URL, which may name a folder and a branch, or from a local folder, but it does not say whether it follows symlinks inside a power, and that decides whether the powers can live on `main` without copies. And the existing `nikovirtala` plugin, whose skill names (`nikovirtala:design-docs`) are in use, has to live beside the new plugins or give way to them; it stays, renamed `nikovirtala-skills` (decision `68tc737r`).

## Goals and non-goals

### Goals

- A plugin is defined once, in this repository, and its Claude plugin and Kiro power are generated from that definition.
- Every skill in the repository stays installable on its own, without the plugin wrapper (decision `rzqy046d`).
- A skill can be in any number of plugins, so each plugin is composed from the same skills instead of splitting them up (decision `cndemsk5`).
- A Kiro user can install a plugin as a power and get its skills loaded natively, by keyword.
- Every path that works today keeps working: the pointer tables, the `skills` CLI and a Claude plugin with every skill, renamed from `nikovirtala` to `nikovirtala-skills` (decision `68tc737r`), so its existing installs reinstall once.

### Non-goals

These four are proposals until Niko confirms them.

- Generating the repositories' `AGENTS.md` tables. The rows are written for each repository (the blog's story-writing row says "Writing or reviewing any side of a track"), so a generated table would lose that. Tables are tailored case by case; the README gives each plugin a starting table instead (decision `phhf09wb`).
- Packaging MCP servers as powers. adr and issues are set up per repository by `init`, with pinned versions, hooks and permission rules that a power cannot carry; kiro-remote serves its skill through MCP.
- Changing how repositories keep their own skills. That is each repository's decision, as blog's `fqap9v65`.
- Plugins for agents other than Claude and Kiro. The `skills` CLI already covers them, one skill at a time.

## Overview

One JSON file, `plugins.json`, defines every plugin: its name, its description, its skills and the keywords that activate it in Kiro. The same file lists the skills that are in no plugin, so that leaving a skill out is a choice, not an oversight. The skill folders stay where they are, at the root.

A Node script, `scripts/build-plugins.mjs`, reads `plugins.json` and writes two things. It rewrites the `plugins` array of `.claude-plugin/marketplace.json`, one entry per plugin, each pointing at its skill folders the way the `nikovirtala` entry does now, plus the `nikovirtala-skills` entry with every skill. And it writes one Kiro power per plugin: a folder with a `plugin.json` in the Agent Plugins format and the plugin's skills under `skills/<skill>/`. Where that folder lives depends on what Kiro can install, which Q-4 tests. The preferred home is `powers/<name>/` on `main`, where each skill is a symlink to its root folder, so nothing is copied and nothing is published. The fallback is a branch per power, `power/<name>`, written by CI with copies of the skills at the branch root.

`node --test` checks that every skill is in at least one plugin or listed as standalone, and that `marketplace.json` matches `plugins.json`. Nothing generated is committed to `main` except `marketplace.json`, which is already there, and, in the preferred home, each power's `plugin.json` and symlinks.

The weakest part is the symlinks. Kiro documents installing a power from a URL that points to a folder in a repository, on `main` or on a branch the URL names, and from a local folder. It does not say whether it follows symlinks inside a power, and symlinks often break when a tool copies files or fetches them through an API instead of cloning. Q-4 tests it; if Kiro does not follow them, the powers move to the fallback branches. Either way, the result is worth reporting to the Kiro team. The keyword activation is the second weak part: Kiro does not document how it matches keywords, so the lists in this design are a first guess to test.

## Detailed design

### The plugins file

```json
{
  "plugins": [
    {
      "name": "storytelling",
      "version": "1.0.0",
      "description": "Write true stories, blog posts and talks in the author's own voice, and keep the voice file current.",
      "skills": ["story-writing", "voice-file"],
      "keywords": ["write the blog post", "tell the story of this project", "write a profile", "structure this talk", "update the voice file", "this doesn't sound like me"]
    },
    {
      "name": "product-development",
      "version": "1.0.0",
      "description": "Decide what to build, design and plan it, hand the work to coding agents and document it.",
      "skills": ["product-visions", "design-docs", "plan-work", "documentation", "coding-agent-feature-prompts", "design-agent-prompts"],
      "keywords": ["write a vision", "write a design doc", "plan the work", "write the docs", "write the prompt for the agent", "what should we design next"]
    }
  ],
  "standalone": ["error-logging"]
}
```

Each plugin's `name` is the name of both the Claude plugin and the Kiro power, so it follows the stricter of the two rules: lower case, digits and single hyphens. It names the job the skills do, so a user of any assistant can tell what they are installing. `description` is shown by both clients. `skills` lists folder names at this repository's root. `keywords` are used only by Kiro, which activates a power when the conversation matches one; Claude Code's own `keywords` field is for discovery, so the script does not copy them into the marketplace.

Keywords are "Typical asks" quoted from the skills' descriptions, five to seven per plugin: phrases people type, rather than single words such as "design", which Power Builder warns cause false activations. They are a first draft; Q-3 tests them.

product-development holds the work from deciding what to build to handing it to coding agents: a vision is an input to a design, a design to a plan, and a plan to the prompts. Its six keywords are one Typical ask from each of its six skills.

Every skill is available on its own, whether or not a plugin holds it: agents read it at `<skill>/SKILL.md` through the pointer tables, and the `skills` CLI installs it alone into any agent it supports. A plugin adds a way to install skills together; it never becomes the only way to get one, and no skill may need it. A skill listed in `standalone` is in no job plugin, only in `nikovirtala-skills`; error-logging is the only one.

### Skills stay at the root

The skill folders do not move to `skills/`. Seven `AGENTS.md` files point at `<skill>/SKILL.md` at the root, the `skills` CLI finds them there, and the tests already treat a root folder with a `SKILL.md` as a skill. The `skills/` layout a power needs is built, not kept: it exists only inside each power, as symlinks or, on a fallback branch, as copies.

A skill's own files go with it. plan-work's `board/` comes along whole, through the symlink or in the copy, so a skill that says "this skill's folder" finds them in the power the same way as in the Claude plugin.

### A skill in several plugins

A plugin lists skills; it does not own them. The same skill can be listed by any number of plugins, and every plugin that lists it gets it from the same root folder. In the Claude marketplace, each plugin's entry points at that folder, so there is still one copy. In each Kiro power, the skill is a symlink to that folder, or on a fallback branch a copy the build makes from it, so no power's version of a skill can drift from the source.

Installing two plugins that share a skill installs it twice. Claude Code keeps the two apart by prefix (`storytelling:design-agent-prompts` and `product-development:design-agent-prompts`). Kiro gets two skills with the same name, and its docs do not say which one loads; Q-8 tests it.

### The Claude marketplace

The marketplace gets one entry per plugin, with `source: "./"`, `strict: false` and the plugin's skills as paths, the shape the `nikovirtala` entry has today. Claude Code allows any number of plugins in one marketplace, and the entry's name becomes the prefix of its skills ([Create a marketplace](https://code.claude.com/docs/en/plugin-marketplaces)), so the storytelling plugin's skills load as `storytelling:story-writing` and `storytelling:voice-file`.

Beside the job plugins, the marketplace keeps one entry with every skill, standalone ones included. Today it is named `nikovirtala`; it becomes `nikovirtala-skills`, the name of the repository and the marketplace, so its skills load as `nikovirtala-skills:design-docs` and it installs as `nikovirtala-skills@nikovirtala-skills`. The README says to install either it or the job plugins, because installing both gives each shared skill twice, under two prefixes. It is a Claude plugin only: a Kiro power with every skill is rejected under Alternatives.

`tests/marketplace.test.mjs` today requires exactly one plugin, listing every skill folder, so it fails as soon as a second entry appears. The PL-6 check replaces its plugin tests: every entry must match `plugins.json`, and the `nikovirtala-skills` entry lists every skill folder, so a new skill still cannot be left out of every Claude plugin.

### The Kiro power

Each power is the Agent Plugins layout Kiro uses for new powers. In the preferred home:

```text
powers/storytelling/
├── plugin.json
└── skills/
    ├── story-writing -> ../../../story-writing
    └── voice-file -> ../../../voice-file
```

On a fallback branch, the same tree sits at the root of `power/storytelling`, with the two skill folders copied instead of linked.

```json
{
  "$schema": "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
  "name": "storytelling",
  "version": "1.0.0",
  "description": "Write true stories, blog posts and talks in the author's own voice, and keep the voice file current.",
  "author": { "name": "Niko Virtala", "url": "https://github.com/nikovirtala" },
  "keywords": ["write the blog post", "tell the story of this project", "write a profile", "structure this talk", "update the voice file", "this doesn't sound like me"],
  "repository": "https://github.com/nikovirtala/skills"
}
```

Six of these fields are the ones Kiro's Create page requires; `repository` is optional, and the Agent Plugins schema itself requires only `$schema` and `name`. There is no `mcp.json` and no `dev.kiro/` folder, because no plugin has MCP servers or Kiro-only instructions. Kiro activates the power by keyword, then loads each skill by its description, as it does standalone skills.

`version` is kept by hand for each plugin in `plugins.json` and copied into `plugin.json`; it is bumped when the plugin's skills or entry change, which review checks (PL-12, decision `9rp8rc7v`). Kiro's install page says an update applies the latest version from the repository and documents no comparing or pinning of versions, so a missed bump is cosmetic. The Q-4 spike notes whether Kiro shows or compares it.

### Publishing

Kiro installs a power from a URL that points to a folder in a repository, from `main` unless the URL names another branch, or from a local folder with "Import power from a folder" ([Install powers](https://kiro.dev/docs/powers/installation/)). It does not say whether it follows symlinks inside a power. Q-4 tests that, both ways.

If Kiro follows them, the powers live in `powers/<name>/` on `main` and install from `https://github.com/nikovirtala/skills/tree/main/powers/storytelling`. The script writes `plugin.json` and the symlinks, `node --test` checks they match `plugins.json` as it does for `marketplace.json`, and there is nothing to publish. The `skills` CLI does not follow the symlinks, so it still lists each skill once, and `node --test` does not run any skill's tests twice through them; both were checked on a copy of this layout. `.markdownlint-cli2.jsonc` ignores `powers/**`, so the linter does not read every skill again through the links.

If Kiro does not follow them, CI force-pushes each power, with copied skills, to branch `power/<name>` on every push to `main`, and it installs from `https://github.com/nikovirtala/skills/tree/power/storytelling`. The branches hold only generated content and are never edited by hand.

The copies go to branches, not into `powers/` on `main`, because copies on `main` are real skill folders: every change to a skill would show in a pull request again for each power that copies it, the linter would read each copy, and a tool that looks for skills in the repository could list them twice.

Either way, Kiro Web gets the power through Kiro's configuration sync from the IDE.

### What does not change

The pointer tables keep working and are still needed: an agent that has the power or the Claude plugin loads the skill itself, and one that has neither, such as a cloud agent in a repository, reads it from the pointer. The README already says installed skills load without the pointer.

### The README

The README gives each plugin a table to start from: each skill's path in this repository and a short "Use when" line, written by hand, in the shape of the tables the seven repositories use (decision `phhf09wb`). A repository copies the table and tailors its rows; nothing generates a repository's `AGENTS.md`. A test checks that each table lists exactly its plugin's skills, so a change to `plugins.json` cannot leave a table behind. It does not check the wording of the "Use when" lines.

## Requirements

| Id | Requirement |
| --- | --- |
| PL-1 | Every plugin MUST be defined in `plugins.json`, with `name`, `version`, `description`, `skills` and `keywords`. |
| PL-2 | Every skill folder MUST appear in `plugins.json`: in the `skills` of one or more plugins, or in `standalone`, never both. |
| PL-3 | A skill MUST work installed alone, naming any other skill only as a next step or an option, never as something it needs to finish. |
| PL-4 | Skill folders MUST stay at the repository root, untouched by the build. |
| PL-5 | `.claude-plugin/marketplace.json` MUST list one entry per plugin in `plugins.json`, with its name, description and skills. |
| PL-6 | `node --test` MUST fail when `marketplace.json` differs from what `plugins.json` produces. |
| PL-7 | The build MUST produce, for each plugin, a power folder with `plugin.json` (`$schema`, `name`, `version`, `description`, `author`, `keywords`) and each of the plugin's skills under `skills/<skill>/`, as a symlink to its root folder or, on a fallback branch, a byte-for-byte copy. |
| PL-8 | A plugin MUST have five to seven keywords. |
| PL-9 | A keyword MUST NOT appear in more than one plugin. |
| PL-10 | Each power MUST install in Kiro from a repository URL and from a local clone. |
| PL-11 | Skill content MUST NOT be copied anywhere on `main`, so a power on `main` holds only its `plugin.json` and symlinks. |
| PL-12 | A plugin's `version` in `plugins.json` SHOULD be bumped whenever its skills or its entry change. |
| PL-13 | The README MUST say, for each plugin, how to install it in Claude and in Kiro, and keep saying how to install each skill alone. |
| PL-14 | Every skill in the repository MUST stay installable on its own, without the plugin wrapper: readable at `<skill>/SKILL.md` at the repository root and installable alone with the `skills` CLI. |
| PL-15 | A skill MUST NOT depend on a plugin: no plugin-only variables such as `${CLAUDE_PLUGIN_ROOT}` or `${PLUGIN_ROOT}` in its files and no plugin-prefixed skill names such as `nikovirtala:design-docs`, both checked by `node --test`. |
| PL-16 | When the powers live on `main`, `node --test` MUST fail when a power folder differs from what `plugins.json` produces. |
| PL-17 | When the powers live on branches, CI MUST publish each power to branch `power/<name>` on every push to `main`. |
| PL-18 | `.markdownlint-cli2.jsonc` MUST ignore `powers/**`, so each skill is linted once. |
| PL-19 | The marketplace MUST hold a `nikovirtala-skills` entry listing every skill folder, standalone ones included. |
| PL-20 | The README MUST carry one hand-written `AGENTS.md` table per plugin, with each skill's path and a short "Use when" line. |
| PL-21 | `node --test` MUST fail when a plugin's README table does not list exactly that plugin's skills. |

PL-16 and PL-17 are alternatives; Q-4 decides which applies. PL-3 is checked in review: a test can find a skill's name in another skill, but not tell a next step from a dependency. A step that a skill takes with another skill, such as story-writing building a voice file with voice-file, says what to do when that skill is not installed, as story-writing's humanizer step does.

## Worked examples

### EX-build: building storytelling

Input: `plugins.json` as above, with `story-writing/` holding only `SKILL.md` and `voice-file/` holding only `SKILL.md`.

Result: `powers/storytelling/` holds one file, `plugin.json`, and one folder, `skills/`, which holds exactly two entries, both symlinks: `skills/story-writing` pointing at `../../../story-writing` and `skills/voice-file` pointing at `../../../voice-file`. `marketplace.json` has an entry `{ "name": "storytelling", "description": "Write true stories, blog posts and talks in the author's own voice, and keep the voice file current.", "source": "./", "strict": false, "skills": ["./story-writing", "./voice-file"] }`. On the fallback, the branch `power/storytelling` instead holds `plugin.json`, `skills/story-writing/SKILL.md` and `skills/voice-file/SKILL.md`, both byte-identical to the root copies, and nothing else.

### EX-new-skill: a skill added without a plugin

Input: a new folder `release-notes/` with a valid `SKILL.md`, listed in the README, not in `plugins.json`.

Result: `node --test` fails on PL-2 with `release-notes is not in plugins.json; list it in a plugin's skills or in standalone`. Adding it to product-development's `skills` without rerunning the script fails on PL-6 with `marketplace.json is out of date; run node scripts/build-plugins.mjs`. After both, the tests pass.

### EX-blog-session: writing a post in Kiro with the power installed

Input: Kiro opens the blog repository, the user has the storytelling power installed, and asks "write the blog post about the new sleeve".

Result: the request contains the keyword "write the blog post", Kiro activates the power and loads story-writing by its description. The blog's `AGENTS.md` still points at `story-writing/SKILL.md` in this repository; the agent has the skill already and does not need the pointer. The blog's own draft-track skill loads from `.kiro/skills` as before. Whether Kiro matches a keyword inside a longer request is what the keyword test in Q-3 checks.

### EX-shared: one skill in both plugins

Input: a `plugins.json` in which storytelling also lists `design-agent-prompts`. This is an illustration only: design-agent-prompts stays in product-development alone (decision `a7refkea`).

Result: the marketplace entries for storytelling and product-development both list `./design-agent-prompts`. `powers/storytelling/skills/design-agent-prompts` and `powers/product-development/skills/design-agent-prompts` both link to `../../../design-agent-prompts`; on the fallback branches, both hold copies byte-identical to it. `node --test` passes: the skill is in two plugins and not in `standalone`.

## Alternatives considered

**Do nothing.** The pointer tables, the `nikovirtala` plugin and the `skills` CLI cover every client today. Kiro gets the generic skills only through pointers or a per-skill install, and Claude gets all nine or none. Rejected because it gives Kiro users no native install of the skills that belong together, which is the gap this design closes.

**One power with every skill**, mirroring the `nikovirtala-skills` plugin. One branch, one install. Rejected because nine skills need keywords for both storytelling and building products, so the power would activate on most conversations and Power Builder's five-to-seven guidance could not hold.

**One power per skill.** Nine powers, each with tight keywords. Every skill already works alone (PL-3, PL-14), so this is a question of convenience: two installs would become eight, each with its own update check and its own keyword list to tune, for skills that are used together. Rejected for that. Kept possible: a plugin with one skill is a valid plugin.

**Move the skills to `skills/` and make the repository one power.** No build. Rejected because it breaks every pointer in seven repositories and still gives only one power.

**Commit copies of the skills under `powers/` on `main`.** No branches and no dependence on symlinks. A test like PL-6 would keep the copies in step. Rejected because copies on `main` are real skill folders: each change to a skill shows in its pull request once more for every power that copies it, the linter reads every copy, and a tool that looks for skills in the repository could list them twice. The fallback branches give Kiro the same tree without putting it on `main`.

**Install copies into each repository with the `skills` CLI.** Every agent working in a repository, cloud agents included, would load the skills natively. Rejected because it is the vendoring blog's `4r4r621x` decided against: seven copies to keep in step.

**Serve the skills through the MCP Skills extension**, as kiro-remote does for its own skill. Rejected because Kiro does not support the extension (kiro-remote's `m58zvahh`), so it would not reach the client this design is for.

## Cross-cutting concerns

**Security.** A power runs nothing on install; it carries Markdown and, for plan-work, files the agent may run when the skill says so, exactly as the Claude plugin does today. Kiro has no signing for powers, so trust rests on the repository. A symlink in a power must point inside the repository, which the PL-16 check confirms. On the fallback, the branches are written only by this repository's CI, and branch protection should stop anyone else pushing to `power/*`.

**Privacy.** None of the skills holds personal data. The voice file lives in the blog repository, not in the storytelling plugin.

**Observability.** A skill that is in no plugin and not standalone, or a stale `marketplace.json` or power folder, shows as a failing `node --test` in the pull request (PL-2, PL-6, PL-16). A failed publish shows as a failed CI run on `main`. Kiro shows an installed power's version and offers updates.

**Agent use.** The keywords decide whether Kiro loads a plugin at all, so they are tested by asking typical questions in a fresh chat (Q-3). Skill descriptions are unchanged and still decide which skill loads. Agents that install nothing keep the pointer tables.

## Open questions

None are open.

Q-3 (keywords), Q-4 (symlinks) and Q-8 (two powers with the same skill) move to the plan as its first gate: one test in Kiro that the rest of the work waits for. The design already covers every outcome. Q-4's result chooses between PL-16 and PL-17, the test tunes the keywords within PL-8 and PL-9, and whatever Kiro does with two copies of a skill, the README names the plugins that overlap. The result also goes to the Kiro team. The text above still names the three by id.

The other questions are answered by this repository's decisions: Q-1 by `9hnrec60` (product-visions in product-development, error-logging in no plugin), Q-2 by `68tc737r` (the plugin with every skill stays, as `nikovirtala-skills`), Q-5 by `9rp8rc7v` (each plugin's version kept by hand), Q-6 by `phhf09wb` (a starting `AGENTS.md` table per plugin), Q-7 by `8dthtm11` (decisions with adr, work with issues) and Q-9 by `a7refkea` (design-agent-prompts in product-development only). Q-10 is answered by PL-3's note: a step taken with another skill says what to do without it.
