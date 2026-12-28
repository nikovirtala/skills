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

Two other kinds of skill exist and stay as they are. The adr and issues tools write their own skill, MCP servers, hooks and permission rules into each repository with `init --setup --skill`, for Claude Code and Kiro ([ark setup design](https://github.com/nikovirtala/ark/blob/main/docs/03-setup-v1.md)). blog, draft and from-mirror-to-map keep skills of their own in `.kiro/skills` with a copy in `.claude/skills`, as blog decision `fqap9v65` sets for the blog; longplay keeps its own only in `.kiro/skills`.

This design covers how a plugin is defined in this repository and how each is published as a Claude plugin and as a Kiro power. It does not change the pointer tables, the tools' setup or the repositories' own skills.

Sources:

- This repository's decisions `rn4cjdtg`, `8dthtm11` (track decisions with adr and work with issues), `9hnrec60`, `cndemsk5`, `rzqy046d`, `68tc737r`, `a7refkea`, `phhf09wb` and `9rp8rc7v`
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

A Node script, `scripts/build-plugins.mjs`, reads `plugins.json` and writes two things. It rewrites the `plugins` array of `.claude-plugin/marketplace.json`, one entry per plugin, each pointing at its skill folders, plus the `nikovirtala-skills` entry with every skill. And, run by CI with `--powers`, it writes one Kiro power per plugin: a folder with a `plugin.json` in the Agent Plugins format and copies of the plugin's skills under `skills/<skill>/`. CI publishes the folders, on every push to `main`, to one generated branch, `powers`, with a folder per power (decision `4hcwpby4`). The design first preferred `powers/<name>/` on `main` with each skill a symlink to its root folder. Task 0.2 of the plan showed that Kiro drops the links, so nothing for the powers lives on `main`.

`node --test` checks that every skill is in at least one plugin or listed as standalone, that `marketplace.json` matches `plugins.json`, and that the built powers hold exact copies of their skills. Nothing generated is committed to `main` except `marketplace.json`, which is already there.

The weakest part is that Kiro's install behaviour is mostly undocumented, so the plan tested it before building (tasks 0.2 and 0.3). Kiro installs a power from a folder URL by cloning the repository and copying the folder, and the copy drops symlinks. It takes only the first path segment after `tree/` as the branch name, so a branch name with a slash cannot be installed. It names a power after the last segment of the URL, not after its `plugin.json`, so a power at a branch root would be named after the repository. The `powers` branch with one folder per power avoids all three, and the findings go to the Kiro team. Keywords turned out not to gate activation: Kiro offered every installed power's skills in every chat, and the skill descriptions picked the one to load.

## Detailed design

### The plugins file

```json
{
  "plugins": [
    {
      "name": "storytelling",
      "version": "1.0.1",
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

Each plugin's `name` is the name of both the Claude plugin and the Kiro power, so it follows the stricter of the two rules: lower case, digits and single hyphens. It names the job the skills do, so a user of any assistant can tell what they are installing. `description` is shown by both clients. `skills` lists folder names at this repository's root. `keywords` are used only by Kiro, where they help people find a power; they do not decide whether its skills load (task 0.3). Claude Code's own `keywords` field is for discovery too, but the script does not copy them into the marketplace.

Keywords are "Typical asks" quoted from the skills' descriptions, five to seven per plugin: phrases people type, rather than single words such as "design", which Power Builder warns cause false activations. Task 0.3 tried them in Kiro and kept them.

product-development holds the work from deciding what to build to handing it to coding agents: a vision is an input to a design, a design to a plan, and a plan to the prompts. Its six keywords are one Typical ask from each of its six skills.

Every skill is available on its own, whether or not a plugin holds it: agents read it at `<skill>/SKILL.md` through the pointer tables, and the `skills` CLI installs it alone into any agent it supports. A plugin adds a way to install skills together; it never becomes the only way to get one, and no skill may need it. A skill listed in `standalone` is in no job plugin, only in `nikovirtala-skills`; error-logging is the only one.

### Skills stay at the root

The skill folders do not move to `skills/`. Seven `AGENTS.md` files point at `<skill>/SKILL.md` at the root, the `skills` CLI finds them there, and the tests already treat a root folder with a `SKILL.md` as a skill. The `skills/` layout a plugin needs is built, not kept: for a power it exists only inside each power on the `powers` branch, as copies the build makes, and for a Claude plugin it is the `plugins/<name>/skills/` folder of links that the build writes (see The Claude marketplace).

A skill's own files go with it. plan-work's `board/` comes along whole in the copy, so a skill that says "this skill's folder" finds them in the power the same way as in the Claude plugin.

### A skill in several plugins

A plugin lists skills; it does not own them. The same skill can be listed by any number of plugins, and every plugin that lists it gets it from the same root folder. In the Claude marketplace, each plugin's folder links to that folder, so there is still one copy. In each Kiro power, the skill is a copy the build makes from that folder on every push to `main`, so no power's version of a skill can drift from the source.

Installing two plugins that share a skill installs it twice. Claude Code keeps the two apart by prefix (`storytelling:design-agent-prompts` and `product-development:design-agent-prompts`). Kiro keeps both copies too, each under its power's prefix (`plugin::storytelling::skill::design-agent-prompts` and `plugin::product-development::skill::design-agent-prompts`), with no warning, and the agent picks one (task 0.2).

### The Claude marketplace

The marketplace gets one entry per plugin, with `strict: false` and `source: "./plugins/<name>"`, a folder that holds only `skills/<skill>`, a relative symlink to the skill's folder at the root (decision `rn4cjdtg`). The entry has no `skills` field, because Claude Code scans the folder's `skills/`, and no `version`, so Claude takes the commit of `main` as the version and an update arrives with every change to `main`. Claude Code allows any number of plugins in one marketplace, and the entry's name becomes the prefix of its skills ([Create a marketplace](https://code.claude.com/docs/en/plugin-marketplaces)), so the storytelling plugin's skills load as `storytelling:story-writing` and `storytelling:voice-file`.

The source is never `./`. With the repository root as the plugin, Claude loads the root `.mcp.json`, which holds the adr and issues servers of this repository's own setup, and the Claude app warns that the plugin includes local MCP servers (issue `zp1fr9ky`). Claude Code 2.1.358 still loads the root `.mcp.json` when the entry sets `mcpServers: {}` with `strict: false`, because it loads `.mcp.json` first and merges what the entry declares into it ([plugin manifest reference](https://code.claude.com/docs/en/plugins-reference#mcpservers)). A plugin folder that holds nothing but skills has no `.mcp.json`, no hooks and no other component. When Claude Code copies the plugin, it replaces each link that points elsewhere in the marketplace by the target's content ([Share files within a marketplace with symlinks](https://code.claude.com/docs/en/plugins/host-marketplace.md#share-files-within-a-marketplace-with-symlinks)), so the installed plugin has real skill folders. Nothing else of the repository's own setup (`.claude`, `.kiro`, `docs`, `tests`, `scripts`) is in a plugin folder.

Beside the job plugins, the marketplace keeps one entry with every skill, standalone ones included. It was named `nikovirtala` until task 3.1 renamed it `nikovirtala-skills`, the name of the repository and the marketplace, so its skills load as `nikovirtala-skills:design-docs` and it installs as `nikovirtala-skills@nikovirtala-skills`. The README says to install either it or the job plugins, because installing both gives each shared skill twice, under two prefixes. It is a Claude plugin only: a Kiro power with every skill is rejected under Alternatives.

The build writes `marketplace.json` and `plugins/` and nothing else. `tests/marketplace.test.mjs` requires every entry to match `plugins.json` (PL-6) and the `nikovirtala-skills` entry to link every skill folder, so a new skill cannot be left out of every Claude plugin. For every entry in `marketplace.json`, it also makes the copy Claude Code makes and fails when the copy has a `.mcp.json`, hooks, or any other component, or when the entry declares one (PL-22). CI installs each plugin from the built marketplace with the Claude Code CLI and fails unless `claude plugin details` lists the plugin's skills, 0 MCP servers and 0 hooks (PL-23).

A clone that cannot make symlinks, such as git on Windows without developer mode, holds text files in place of the links, and a marketplace added from such a clone would load no skills. The Claude app reads the marketplace from GitHub; that it resolves the links, and that it accepts a plugin with no `plugin.json` when `strict` is `false`, is checked by hand after a merge.

### The Kiro power

Each power is the Agent Plugins layout Kiro uses for new powers, in a folder named after the power at the root of the `powers` branch:

```text
storytelling/
├── plugin.json
└── skills/
    ├── story-writing/   (a copy of the root folder)
    └── voice-file/      (a copy of the root folder)
```

```json
{
  "$schema": "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
  "name": "storytelling",
  "version": "1.0.1",
  "description": "Write true stories, blog posts and talks in the author's own voice, and keep the voice file current.",
  "author": { "name": "Niko Virtala", "url": "https://github.com/nikovirtala" },
  "keywords": ["write the blog post", "tell the story of this project", "write a profile", "structure this talk", "update the voice file", "this doesn't sound like me"],
  "repository": "https://github.com/nikovirtala/skills"
}
```

Six of these fields are the ones Kiro's Create page requires; `repository` is optional, and the Agent Plugins schema itself requires only `$schema` and `name`. There is no `mcp.json` and no `dev.kiro/` folder, because no plugin has MCP servers or Kiro-only instructions. Kiro offers the power's skills in every chat and loads each by its description, as it does standalone skills.

`version` is kept by hand for each plugin in `plugins.json` and copied into `plugin.json`; it is bumped when the plugin's skills or entry change, which review checks (PL-12, decision `9rp8rc7v`). Kiro's install page says an update applies the latest version from the repository and documents no comparing or pinning of versions, so a missed bump is cosmetic. Task 0.2 found that Kiro's Powers panel shows no version at all.

### Publishing

Kiro installs a power from a URL that points to a folder in a repository, from `main` unless the URL names another branch, or from a local folder with "Import power from a folder" ([Install powers](https://kiro.dev/docs/powers/installation/)).

CI publishes the powers (`.github/workflows/powers.yml`). On every pull request it builds them, to show the build works. On every push to `main` it builds them again and force-pushes the result to the `powers` branch as one commit, skipping the push when nothing changed. Each power installs from `https://github.com/nikovirtala/skills/tree/powers/<name>`, or from `<clone>/<name>` in a clone of that branch. The branch holds only generated content and is never edited by hand. It is not protected: GitHub does not let a ruleset exempt GitHub Actions on a user-owned repository, and the next push to `main` that changes a power overwrites any hand edit.

The copies go to a branch, not into `powers/` on `main`, because copies on `main` are real skill folders: every change to a skill would show in a pull request again for each power that copies it, the linter would read each copy, and a tool that looks for skills in the repository could list them twice.

Kiro Web gets the power through Kiro's configuration sync from the IDE.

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
| PL-4 | Skill folders MUST stay at the repository root, untouched by the build, which writes only `marketplace.json` and `plugins/`. |
| PL-5 | `.claude-plugin/marketplace.json` MUST list one entry per plugin in `plugins.json`, with its name and description and a source `./plugins/<name>` whose `skills/` links to the plugin's skills. |
| PL-6 | `node --test` MUST fail when `marketplace.json` differs from what `plugins.json` produces. |
| PL-7 | The build MUST produce, for each plugin, a power folder with `plugin.json` (`$schema`, `name`, `version`, `description`, `author`, `keywords`) and a byte-for-byte copy of each of the plugin's skills under `skills/<skill>/`. |
| PL-8 | A plugin MUST have five to seven keywords. |
| PL-9 | A keyword MUST NOT appear in more than one plugin. |
| PL-10 | Each power MUST install in Kiro from a repository URL and from a local clone. |
| PL-11 | Skill content MUST NOT be copied anywhere on `main`: the powers' copies exist only on the `powers` branch, and `plugins/` holds links. |
| PL-12 | A plugin's `version` in `plugins.json` SHOULD be bumped whenever its skills or its entry change. |
| PL-13 | The README MUST say, for each plugin, how to install it in Claude and in Kiro, and keep saying how to install each skill alone. |
| PL-14 | Every skill in the repository MUST stay installable on its own, without the plugin wrapper: readable at `<skill>/SKILL.md` at the repository root and installable alone with the `skills` CLI. |
| PL-15 | A skill MUST NOT depend on a plugin: no plugin-only variables such as `${CLAUDE_PLUGIN_ROOT}` or `${PLUGIN_ROOT}` in its files and no plugin-prefixed skill names such as `nikovirtala:design-docs`, both checked by `node --test`. |
| PL-16 | Withdrawn: powers on `main` with symlinked skills. Kiro drops the links (decision `4hcwpby4`). |
| PL-17 | CI MUST publish every power to the `powers` branch, in a folder named after the power, on every push to `main`. |
| PL-18 | Withdrawn: the markdownlint ignore of `powers/**`. `main` has no `powers/` folder. |
| PL-19 | The marketplace MUST hold a `nikovirtala-skills` entry listing every skill folder, standalone ones included. |
| PL-20 | The README MUST carry one hand-written `AGENTS.md` table per plugin, with each skill's path and a short "Use when" line. |
| PL-21 | `node --test` MUST fail when a plugin's README table does not list exactly that plugin's skills. |
| PL-22 | No marketplace entry MAY carry an MCP server or a hook of this repository: `node --test` MUST fail for any entry, present or added later, whose source is not a folder under `plugins/`, that declares a component itself, or whose copy, made as Claude Code makes it, has a `.mcp.json`, hooks or another component. |
| PL-23 | CI MUST install each plugin of the built marketplace with the Claude Code CLI and fail unless `claude plugin details` lists the plugin's skills, 0 MCP servers and 0 hooks. |

PL-16 and PL-18 were withdrawn when decision `4hcwpby4` chose the `powers` branch; their ids are not reused. PL-3 is checked in review: a test can find a skill's name in another skill, but not tell a next step from a dependency. A step that a skill takes with another skill, such as story-writing building a voice file with voice-file, says what to do when that skill is not installed, as story-writing's humanizer step does.

## Worked examples

### EX-build: building storytelling

Input: `plugins.json` as above, with `story-writing/` holding only `SKILL.md` and `voice-file/` holding only `SKILL.md`.

Result: `marketplace.json` has an entry `{ "name": "storytelling", "description": "Write true stories, blog posts and talks in the author's own voice, and keep the voice file current.", "source": "./plugins/storytelling", "strict": false }`, and `plugins/storytelling/skills/` holds the links `story-writing` and `voice-file`, to `../../../story-writing` and `../../../voice-file`. On the `powers` branch, `storytelling/` holds `plugin.json`, `skills/story-writing/SKILL.md` and `skills/voice-file/SKILL.md`, both byte-identical to the root copies, and nothing else.

### EX-new-skill: a skill added without a plugin

Input: a new folder `release-notes/` with a valid `SKILL.md`, listed in the README, not in `plugins.json`.

Result: `node --test` fails on PL-2 with `release-notes is not in plugins.json; list it in a plugin's skills or in standalone`. Adding it to product-development's `skills` without rerunning the script fails on PL-6 with `marketplace.json is out of date; run node scripts/build-plugins.mjs`. After both, the tests pass.

### EX-blog-session: writing a post in Kiro with the power installed

Input: Kiro opens the blog repository, the user has the storytelling power installed, and asks "write the blog post about the new sleeve".

Result: Kiro offers the power's skills and loads story-writing by its description; the keyword "write the blog post" is not what triggers it. The blog's `AGENTS.md` still points at `story-writing/SKILL.md` in this repository; the agent has the skill already and does not need the pointer. The blog's own draft-track skill loads from `.kiro/skills` as before. In task 0.3, the same ask without the keyword loaded the same skill.

### EX-shared: one skill in both plugins

Input: a `plugins.json` in which storytelling also lists `design-agent-prompts`. This is an illustration only: design-agent-prompts stays in product-development alone (decision `a7refkea`).

Result: `plugins/storytelling/skills/design-agent-prompts` and `plugins/product-development/skills/design-agent-prompts` are both links to `design-agent-prompts/`. On the `powers` branch, `storytelling/skills/design-agent-prompts` and `product-development/skills/design-agent-prompts` are both copies byte-identical to it. `node --test` passes: the skill is in two plugins and not in `standalone`.

## Alternatives considered

**Do nothing.** The pointer tables, the `nikovirtala` plugin and the `skills` CLI cover every client today. Kiro gets the generic skills only through pointers or a per-skill install, and Claude gets all nine or none. Rejected because it gives Kiro users no native install of the skills that belong together, which is the gap this design closes.

**One power with every skill**, mirroring the `nikovirtala-skills` plugin. One branch, one install. Rejected because nine skills need keywords for both storytelling and building products, so the power would activate on most conversations and Power Builder's five-to-seven guidance could not hold.

**One power per skill.** Nine powers, each with tight keywords. Every skill already works alone (PL-3, PL-14), so this is a question of convenience: two installs would become eight, each with its own update check and its own keyword list to tune, for skills that are used together. Rejected for that. Kept possible: a plugin with one skill is a valid plugin.

**Move the skills to `skills/` and make the repository one power.** No build. Rejected because it breaks every pointer in seven repositories and still gives only one power.

**Declare no MCP servers in each entry (`mcpServers: {}`, `strict: false`), keeping `source: "./"`.** One line per entry. Rejected because Claude Code loads the root `.mcp.json` first and merges the entry's servers into it, so the entry cannot take a server away; tried with Claude Code 2.1.358, `claude plugin details` still listed `adr` and `issues`. The docs also give no promise that the Claude app does not read the root `.mcp.json` when it copies the repository.

**Point each Claude entry at its folder on the `powers` branch with a `git-subdir` source.** The folders already hold only the skills, as copies. It works in Claude Code 2.1.358: `claude plugin details` lists the skills and 0 MCP servers. Rejected because the `plugin.json` that Kiro requires carries the version kept by hand (decision `9rp8rc7v`), and Claude Code took it as the plugin's version, which keeps users on that version until it is bumped, so a change to `main` would reach Claude users only with a bump. A pull request also could not install its own plugins before the merge, and the entry with every skill would need a folder on a branch of Kiro powers.

**Commit copies of the skills under `powers/` on `main`.** No branches and no dependence on symlinks. A test like PL-6 would keep the copies in step. Rejected because copies on `main` are real skill folders: each change to a skill shows in its pull request once more for every power that copies it, the linter reads every copy, and a tool that looks for skills in the repository could list them twice. The fallback branches give Kiro the same tree without putting it on `main`.

**Install copies into each repository with the `skills` CLI.** Every agent working in a repository, cloud agents included, would load the skills natively. Rejected because it is the vendoring blog's `4r4r621x` decided against: seven copies to keep in step.

**Serve the skills through the MCP Skills extension**, as kiro-remote does for its own skill. Rejected because Kiro does not support the extension (kiro-remote's `m58zvahh`), so it would not reach the client this design is for.

## Cross-cutting concerns

**Security.** A Claude plugin carries only skills: no entry has an MCP server or a hook, so installing one does not start the adr and issues servers of this repository's setup, and `node --test` keeps it so (PL-22). A power runs nothing on install; it carries Markdown and, for plan-work, files the agent may run when the skill says so, exactly as the Claude plugin does today. Kiro has no signing for powers, so trust rests on the repository. The `powers` branch is written by this repository's CI from `main`, so a power holds only what a reviewed pull request put there. The branch is not protected, because GitHub cannot exempt GitHub Actions from a ruleset on a user-owned repository; only the repository's owner can push to it, and CI overwrites it on the next push to `main` that changes a power.

**Privacy.** None of the skills holds personal data. The voice file lives in the blog repository, not in the storytelling plugin.

**Observability.** A skill that is in no plugin and not standalone, or a stale `marketplace.json`, `plugins/` folder or power folder, shows as a failing `node --test` in the pull request (PL-2, PL-6, PL-7). A plugin that does not install, or that lists an MCP server, a hook or too few skills, shows as a failing `claude-plugins` job (PL-23). A failed publish shows as a failed CI run on `main`. Kiro shows no version for an installed power.

**Agent use.** Skill descriptions decide which skill loads, in Claude Code and in Kiro; task 0.3 found that Kiro's keywords do not gate a power's skills. The descriptions are unchanged. Agents that install nothing keep the pointer tables.

## Open questions

None are open.

Q-3 (keywords), Q-4 (symlinks) and Q-8 (two powers with the same skill) moved to the plan as its first gate and were answered in Kiro by tasks 0.2 and 0.3. Q-4: Kiro drops symlinked skills, so the powers are copies on the `powers` branch (decision `4hcwpby4`, which withdrew PL-16 and PL-18). Q-3: keywords do not gate activation; the draft lists were kept within PL-8 and PL-9. Q-8: Kiro keeps both copies of a shared skill under each power's prefix. The findings also go to the Kiro team (task 0.4).

The other questions are answered by this repository's decisions: Q-1 by `9hnrec60` (product-visions in product-development, error-logging in no plugin), Q-2 by `68tc737r` (the plugin with every skill stays, as `nikovirtala-skills`), Q-5 by `9rp8rc7v` (each plugin's version kept by hand), Q-6 by `phhf09wb` (a starting `AGENTS.md` table per plugin), Q-7 by `8dthtm11` (decisions with adr, work with issues) and Q-9 by `a7refkea` (design-agent-prompts in product-development only). Q-10 is answered by PL-3's note: a step taken with another skill says what to do without it.
