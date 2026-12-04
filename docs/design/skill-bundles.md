# Design document: Skill bundles for Claude plugins and Kiro powers

Dec 4, 2026 · drafted by Claude for @Niko Virtala

## Context and scope

This design groups the generic skills in this repository into bundles, defined once, and publishes each bundle as a Claude plugin and as a Kiro power, so that skills that belong together install together in either client.

The generic skills reach agents in two ways today. Inside a repository, `AGENTS.md` lists the skills that repository uses, with each skill's path here and when to use it, and agents read the skill from GitHub. Outside a repository, the `nikovirtala` Claude plugin installs all nine skills at once, and the `skills` CLI installs them into other agents one at a time. There is no Kiro power, and no way to install only the skills that belong together.

The groups already exist, written by hand. Seven repositories under `github.com/nikovirtala` list a subset of the generic skills in their `AGENTS.md`, and the subsets fall into two groups:

| Repository | Generic skills its `AGENTS.md` lists |
| --- | --- |
| blog | story-writing, voice-file, design-docs, plan-work, documentation, coding-agent-feature-prompts, design-agent-prompts |
| from-mirror-to-map | story-writing, voice-file, design-agent-prompts |
| draft, longplay | design-docs, plan-work, documentation, coding-agent-feature-prompts, design-agent-prompts |
| ark, artifact, kiro-remote | design-docs, plan-work, documentation, coding-agent-feature-prompts |

Writing (story-writing, voice-file) and building (design-docs to the agent prompts) are the two groups: **blog authoring** and **product lifecycle**. product-visions and error-logging appear in no repository's list.

Two other kinds of skill exist and stay as they are. The adr and issues tools write their own skill, MCP servers, hooks and permission rules into each repository with `init --setup`, for Claude Code and Kiro ([ark setup design](https://github.com/nikovirtala/ark/blob/main/docs/03-setup-v1.md)). blog, draft, from-mirror-to-map and longplay keep skills of their own in `.kiro/skills` with a copy in `.claude/skills` (blog decision `fqap9v65`).

This design covers how a bundle is defined in this repository and how each bundle is published as a Claude plugin and as a Kiro power. It does not change the pointer tables, the tools' setup or the repositories' own skills.

Sources:

- This repository: `README.md`, `.claude-plugin/marketplace.json`, `tests/skills.test.mjs`, each skill's `SKILL.md`
- The `AGENTS.md` of ark, artifact, blog, draft, from-mirror-to-map, kiro-remote and longplay
- blog decisions `4r4r621x` (read the generic skills from nikovirtala/skills instead of copying them) and `fqap9v65` (every recurring blog job is a skill in the blog's repository)
- ark decision `sn05krfv` and the [ark setup design](https://github.com/nikovirtala/ark/blob/main/docs/03-setup-v1.md)
- kiro-remote decision `m58zvahh` (skills through the MCP Skills extension; Kiro does not support it)
- Kiro docs: [Powers](https://kiro.dev/docs/powers/), [Create powers](https://kiro.dev/docs/powers/create/), [Install powers](https://kiro.dev/docs/powers/installation/), [Skills](https://kiro.dev/docs/skills/); [Kiro powers now support Agent Plugins](https://kiro.dev/blog/powers-supports-plugins/); the [Power Builder power](https://github.com/kirodotdev/powers/tree/main/power-builder)
- Claude Code docs: [Create a marketplace](https://code.claude.com/docs/en/plugin-marketplaces), [Plugin manifest reference](https://code.claude.com/docs/en/plugins-reference)
- [Agent Plugins](https://agent-plugins.org/) and the [Agent Skills specification](https://agentskills.io/specification)

## Why a design doc

Three choices are open and depend on each other. A bundle can be a Claude plugin and a Kiro power at once only if the skills keep one home, but Kiro wants a power's skills under `skills/` beside a `plugin.json`, while seven repositories point at `design-docs/SKILL.md` at this repository's root. Kiro installs a power from a repository URL or a local folder, and it is not documented whether that URL can name a folder inside a repository. And the existing `nikovirtala` plugin, whose skill names (`nikovirtala:design-docs`) are in use, has to live beside the new bundle plugins or give way to them.

## Goals and non-goals

### Goals

- A bundle is defined once, in this repository, and the Claude plugin and the Kiro power for it are generated from that definition.
- Each skill belongs to one bundle and still works installed on its own.
- A Kiro user can install a bundle as a power and get its skills loaded natively, by keyword.
- Every path that works today keeps working: the pointer tables, the `nikovirtala` plugin install and the `skills` CLI.

### Non-goals

These four are proposals until Niko confirms them.

- Generating the repositories' `AGENTS.md` tables. The rows are written for each repository (the blog's story-writing row says "Writing or reviewing any side of a track"), so a generated table would lose that. See Q-6.
- Packaging MCP servers as powers. adr and issues are set up per repository by `init`, with pinned versions, hooks and permission rules that a power cannot carry; kiro-remote serves its skill through MCP.
- Changing how repositories keep their own skills. That is each repository's decision, as blog's `fqap9v65`.
- Bundles for agents other than Claude and Kiro. The `skills` CLI already covers them, one skill at a time.

## Overview

A bundle is a small JSON file, `bundles/<name>.json`, that names the bundle, describes it, lists its skills and gives Kiro the keywords that activate it. The skill folders stay where they are, at the root.

A Node script, `scripts/build-bundles.mjs`, reads the bundle files and writes two things. It rewrites the `plugins` array of `.claude-plugin/marketplace.json`, one plugin per bundle, each pointing at its skill folders the way the `nikovirtala` plugin does now. And it builds one Kiro power per bundle into `build/powers/<name>/`: a `plugin.json` in the Agent Plugins format and a byte-for-byte copy of each skill under `skills/<skill>/`. CI pushes each power to its own branch, `power/<name>`, with the power at the branch root, so it installs from the URL of that branch.

`node --test` checks that every skill is in exactly one bundle and that `marketplace.json` matches the bundle files. Nothing generated is committed to `main` except `marketplace.json`, which is already there.

The weakest part is the power branches. Kiro documents installing from a repository URL, from `main` unless the URL names a branch, and documents that a power can sit in a subfolder, but not how to install a subfolder from a URL. If a branch URL installs as described, the design holds; if Kiro rejects it, the powers need another home (Q-4). The keyword activation is the second weak part: Kiro does not document how it matches keywords, so the lists in this design are a first guess to test.

## Detailed design

### The bundle file

```json
{
  "name": "blog-authoring",
  "description": "Write true stories and blog posts in the author's own voice, and keep the voice file current.",
  "skills": ["story-writing", "voice-file"],
  "keywords": ["blog post", "write the story", "personal essay", "structure this talk", "voice file", "doesn't sound like me"]
}
```

`name` is the plugin's and the power's name, so it follows the stricter of the two rules: lower case, digits and single hyphens. `description` is shown by both clients. `skills` lists folder names at this repository's root. `keywords` are used only by Kiro, which activates a power when the conversation matches one; Claude Code's own `keywords` field is for discovery, so the script does not copy them into the marketplace.

Keywords come from the "Typical asks" in each skill's description, five to seven per bundle, as phrases people type rather than single words such as "design", which Power Builder warns cause false activations.

The two bundles, as proposed:

| Bundle | Skills | Draft keywords |
| --- | --- | --- |
| blog-authoring | story-writing, voice-file | as in the example above |
| product-lifecycle | product-visions, design-docs, plan-work, documentation, coding-agent-feature-prompts, design-agent-prompts, error-logging | "design doc", "plan the work", "break the design into issues", "write the docs", "write the prompt for the agent", "write a vision", "error logging" |

product-lifecycle has seven skills and needs keywords that cover all of them; seven is the upper end of Power Builder's guidance. Whether product-visions and error-logging belong here is Q-1.

### Skills stay at the root

The skill folders do not move to `skills/`. Seven `AGENTS.md` files point at `<skill>/SKILL.md` at the root, the `skills` CLI finds them there, and the tests already treat a root folder with a `SKILL.md` as a skill. The `skills/` layout a power needs is built, not kept: only the power branch has it.

A skill's own files go with it. plan-work's `board/` and error-logging's `templates/` are copied whole, so a skill that says "this skill's folder" finds them in the power the same way as in the plugin.

### The Claude marketplace

The marketplace gets one entry per bundle, with `source: "./"`, `strict: false` and the bundle's skills as paths, the shape the `nikovirtala` entry has today. Claude Code allows any number of plugins in one marketplace, and the entry's name becomes the prefix of its skills ([Create a marketplace](https://code.claude.com/docs/en/plugin-marketplaces)), so the blog bundle's skills load as `blog-authoring:story-writing`. Whether the `nikovirtala` entry stays beside them is Q-2.

### The Kiro power

Each power is the Agent Plugins layout Kiro has used for new powers since IDE 1.0.288:

```text
power/blog-authoring (branch root)
├── plugin.json
└── skills/
    ├── story-writing/SKILL.md
    └── voice-file/SKILL.md
```

```json
{
  "$schema": "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
  "name": "blog-authoring",
  "version": "1.0.0",
  "description": "Write true stories and blog posts in the author's own voice, and keep the voice file current.",
  "author": { "name": "Niko Virtala", "url": "https://github.com/nikovirtala" },
  "keywords": ["blog post", "write the story", "personal essay", "structure this talk", "voice file", "doesn't sound like me"],
  "repository": "https://github.com/nikovirtala/skills"
}
```

The six fields are the ones Kiro's Create page requires; the Agent Plugins schema itself requires only `$schema` and `name`. There is no `mcp.json` and no `dev.kiro/` folder, because no bundle has MCP servers or Kiro-only instructions. Kiro activates the power by keyword, then loads each skill by its description, as it does standalone skills.

`version` changes only when the power's content changes, so the script derives it from the bundle and its skills (Q-5). Kiro itself installs the latest commit of the branch and offers "Check for updates"; it does not pin versions.

### Publishing

On every push to `main`, CI runs the script and force-pushes each `build/powers/<name>/` to branch `power/<name>`. A power is installed with Kiro's "Import power from a repository URL", giving `https://github.com/nikovirtala/skills/tree/power/blog-authoring`, or with "Import power from a folder" from a local build. Kiro Web gets the power through Kiro's configuration sync from the IDE.

The branches hold only generated content and are never edited by hand. This keeps copies out of `main`, in line with blog's `4r4r621x`, while giving Kiro a repository root to install from.

### What does not change

The pointer tables keep working and are still needed: an agent that has the power or the plugin loads the skill itself, and one that has neither, such as a cloud agent in a repository, reads it from the pointer. The README already says installed skills load without the pointer.

## Requirements

| Id | Requirement |
| --- | --- |
| SB-1 | Each bundle MUST be defined in one file, `bundles/<name>.json`, with `name`, `description`, `skills` and `keywords`. |
| SB-2 | Every skill folder MUST be listed in exactly one bundle. |
| SB-3 | A skill MUST refer to a skill in another bundle only conditionally ("if it is available"), so that it works installed alone. |
| SB-4 | Skill folders MUST stay at the repository root; the build MUST NOT change any file in them. |
| SB-5 | `.claude-plugin/marketplace.json` MUST list one plugin per bundle, with the bundle's name, description and skills. |
| SB-6 | `node --test` MUST fail when `marketplace.json` differs from what the bundle files produce. |
| SB-7 | The build MUST produce, for each bundle, a power folder with `plugin.json` (`$schema`, `name`, `version`, `description`, `author`, `keywords`) and a byte-for-byte copy of each skill under `skills/<skill>/`. |
| SB-8 | A bundle MUST have five to seven keywords. |
| SB-9 | A keyword MUST NOT appear in more than one bundle. |
| SB-10 | CI MUST publish each power to branch `power/<name>` on every push to `main`. |
| SB-11 | Generated power content MUST NOT be committed to `main`. |
| SB-12 | A power's `version` SHOULD change exactly when its generated content changes. |
| SB-13 | The README MUST say, for each bundle, how to install it as a Claude plugin and as a Kiro power. |

SB-10 and SB-11 depend on Q-4.

## Worked examples

### EX-build: building blog-authoring

Input: `bundles/blog-authoring.json` as above, with `story-writing/` holding only `SKILL.md` and `voice-file/` holding only `SKILL.md`.

Result: `build/powers/blog-authoring/` holds exactly three files, `plugin.json`, `skills/story-writing/SKILL.md` and `skills/voice-file/SKILL.md`. Both SKILL.md files are byte-identical to the root copies. `marketplace.json` has an entry `{ "name": "blog-authoring", "description": "Write true stories and blog posts in the author's own voice, and keep the voice file current.", "source": "./", "strict": false, "skills": ["./story-writing", "./voice-file"] }`. On `main`, the branch `power/blog-authoring` contains the same three files and nothing else.

### EX-new-skill: a skill added without a bundle

Input: a new folder `release-notes/` with a valid `SKILL.md`, listed in the README, in no bundle file.

Result: `node --test` fails on SB-2 with `release-notes is in no bundle; add it to exactly one bundles/*.json`. Adding it to `product-lifecycle.json` without rerunning the script fails on SB-6 with `marketplace.json is out of date; run node scripts/build-bundles.mjs`. After both, the tests pass.

### EX-blog-session: writing a post in Kiro with the power installed

Input: Kiro opens the blog repository, the user has the blog-authoring power installed, and asks "write the blog post about the new sleeve".

Result: the phrase matches the keyword "blog post", Kiro activates the power and loads story-writing by its description. The blog's `AGENTS.md` still points at `story-writing/SKILL.md` in this repository; the agent has the skill already and does not need the pointer. The blog's own draft-track skill loads from `.kiro/skills` as before. Whether Kiro matches "write the blog post" to "blog post" is what the keyword test in Q-3 checks.

## Alternatives considered

**Do nothing.** The pointer tables, the `nikovirtala` plugin and the `skills` CLI cover every client today. Kiro gets the generic skills only through pointers or a per-skill install, and Claude gets all nine or none. Rejected because it gives Kiro users no native install of the skills that belong together, which is the gap this design closes.

**One power with every skill**, mirroring the `nikovirtala` plugin. One branch, one install. Rejected because nine skills need keywords for both writing and building, so the power would activate on most conversations and Power Builder's five-to-seven guidance could not hold.

**One power per skill.** Nine powers, each with tight keywords. Rejected for the bundles because design-docs, plan-work and the prompt skills refer to each other, and installing them one by one is how a reference ends up pointing at a skill that is not there. Kept possible: a bundle with one skill is a valid bundle.

**Move the skills to `skills/` and make the repository one power.** No build. Rejected because it breaks every pointer in seven repositories and still gives only one power.

**Commit the power folders under `powers/` on `main`.** No branches, reviewable copies, installable from a local clone. Rejected for now because the copies would sit beside their sources on `main`, which blog's `4r4r621x` decided against for the same reason, and because installing a subfolder from a URL is not documented. It becomes the choice if branch URLs fail (Q-4).

**Install copies into each repository with the `skills` CLI.** Every agent working in a repository, cloud agents included, would load the skills natively. Rejected because it is the vendoring blog's `4r4r621x` decided against: seven copies to keep in step.

**Serve the skills through the MCP Skills extension**, as kiro-remote does for its own skill. Rejected because Kiro does not support the extension (kiro-remote's `m58zvahh`), so it would not reach the client this design is for.

## Cross-cutting concerns

**Security.** A power runs nothing on install; it carries Markdown and, for plan-work and error-logging, files the agent may run when the skill says so, exactly as the plugin does today. Kiro has no signing for powers, so trust rests on the repository: the branches are written only by this repository's CI, and branch protection should stop anyone else pushing to `power/*`.

**Privacy.** None of the bundled skills holds personal data. The voice file lives in the blog repository, not in the blog-authoring bundle.

**Observability.** A wrong bundle shows as a failing `node --test` in the pull request (SB-2, SB-6). A failed publish shows as a failed CI run on `main`. Kiro shows an installed power's version and offers updates.

**Agent use.** The keywords decide whether Kiro loads a bundle at all, so they are tested by asking typical questions in a fresh chat (Q-3). Skill descriptions are unchanged and still decide which skill loads. Agents that install nothing keep the pointer tables.

## Open questions

| Id | Question | Recommendation | Decides |
| --- | --- | --- | --- |
| Q-1 | Do product-visions and error-logging belong to product-lifecycle? No repository lists them today. | Yes: product-visions leads to design-docs, and error-logging is part of building. | Niko |
| Q-2 | Does the `nikovirtala` plugin stay beside the bundle plugins? Installing both gives each skill twice, under two prefixes. | Keep it, generated as the union of all bundles, and say in the README to install either it or bundles. | Niko |
| Q-3 | Which keywords activate each bundle? | Start from the draft lists; test each with three typical asks in a fresh Kiro chat and keep the ones that activate the right bundle only. | Niko |
| Q-4 | Does Kiro install a power from a branch URL whose root is the power? | Spike: push one branch by hand and import it. If it fails, commit `powers/<name>/` on `main` and install from a local clone. | Niko, after the spike |
| Q-5 | Where does a power's `version` come from? | A content hash mapped to a patch number by the script, so SB-12 holds without hand edits. | Niko |
| Q-6 | Should the README carry a ready-made `AGENTS.md` table per bundle? | Yes, as a starting point repositories copy and then tailor; not generated into the repositories. | Niko |
| Q-7 | This repository has no decision log. Where do the decisions from Q-1 to Q-6 go? | Set up adr here, as in the other repositories, and record each answer as a decision. | Niko |
