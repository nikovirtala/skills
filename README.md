# Skills

Agent skills for the work around the code: deciding what to build, designing it, planning it, keeping its errors honest, writing about it and writing the skills themselves. Each skill is a folder with a `SKILL.md`, and works in any agent that reads skills.

- `code-review`: have a change checked against what was decided, by an agent that wrote neither its prompt nor its code, and say what the owner needs to know before it merges.
- `coding-agent-feature-prompts`: choose the next feature and write the prompt for a coding agent.
- `design-agent-prompts`: choose the next piece of design work on a UI and write the prompt for a coding agent.
- `design-docs`: write and review design docs: trade-offs, marked requirements, worked examples and open questions that end as decisions.
- `documentation`: write and review documentation one page at a time, in the four kinds of Diátaxis, citing the records it rests on.
- `error-logging`: make sure no error loses its source: what every failure log keeps, one module per language that keeps it, and the lint rules, guard scan and tests that refuse the rest.
- `plan-work`: turn a design into phases, gates and one-pull-request tasks, recorded as issues, with a delivery board built from them when you look.
- `product-visions`: write and review a product vision, working backwards from the customer, with a press release and FAQ.
- `story-writing`: find the story before the prose, then write a true story or a talk in the author's own voice.
- `voice-file`: build and keep current the voice file that records how an author writes, learning from their writing, rules and edits.
- `writing-skills`: write a skill that is shown to beat the same agent without it, with the evidence kept in a ledger beside it: scope, find the gap, write the delta, prove it, route it and keep it.

## Install

### As a Claude plugin

This repository is a Claude Code plugin marketplace. It has one plugin per job and one plugin with every skill:

| Plugin | Skills | Install |
| --- | --- | --- |
| `storytelling` | story-writing, voice-file | `/plugin install storytelling@nikovirtala-skills` |
| `product-development` | product-visions, design-docs, plan-work, documentation, coding-agent-feature-prompts, design-agent-prompts, code-review | `/plugin install product-development@nikovirtala-skills` |
| `nikovirtala-skills` | every skill, error-logging and writing-skills included | `/plugin install nikovirtala-skills@nikovirtala-skills` |

Install either the plugin with every skill or the job plugins you need, not both: a skill in both would load twice, under two prefixes. Add the marketplace first, then install, for example:

```text
/plugin marketplace add nikovirtala/skills
/plugin install storytelling@nikovirtala-skills
```

On Claude Code 2.1.275 or later, `/plugin install storytelling --marketplace nikovirtala/skills` does both in one step.

A Claude plugin carries skills and nothing else: no MCP server, no hook, none of this repository's own setup. CI builds each plugin as a folder with real copies of its skills and publishes them to the [`claude-plugins`](https://github.com/nikovirtala/skills/tree/claude-plugins) branch, which the marketplace's entries point at; the skills themselves stay at the root of `main`. A plugin holds each skill as it is at the root, without its `evals/` (the cases and ledger for work on the skill), its `*.test.mjs` files and `scripts/fixtures/`.

A plugin's skills load under its name, for example `storytelling:story-writing` or `nikovirtala-skills:design-docs`. Anywhere else Claude takes a plugin marketplace, add it as `nikovirtala/skills`.

If you installed the plugin with every skill when it was called `nikovirtala`, its skills loaded as `nikovirtala:<skill>`. Replace it once:

```text
/plugin uninstall nikovirtala@nikovirtala-skills
/plugin marketplace update nikovirtala-skills
/plugin install nikovirtala-skills@nikovirtala-skills
```

If a plugin is missing in the Claude app: open "Manage marketplaces", look for the badge "1 skipped" (or "N skipped") beside the marketplace and click it. The app says why it skipped each plugin, for example "Duplicate skill name 'release-notes' found in ..." when a plugin holds two `SKILL.md` files of the same name: the app counts every `SKILL.md` in a plugin as a skill, at any depth. Choose "Check for updates" on the marketplace after a change.

Update to the latest skills with:

```text
/plugin marketplace update nikovirtala-skills
```

### As a Kiro power

Each job plugin is also a Kiro power, built from the same skills and published by CI to the [`powers`](https://github.com/nikovirtala/skills/tree/powers) branch, one folder per power. In Kiro's Powers panel, choose "Import power from a repository URL" and paste the power's URL:

| Power | Skills | Repository URL |
| --- | --- | --- |
| `storytelling` | story-writing, voice-file | `https://github.com/nikovirtala/skills/tree/powers/storytelling` |
| `product-development` | product-visions, design-docs, plan-work, documentation, coding-agent-feature-prompts, design-agent-prompts, code-review | `https://github.com/nikovirtala/skills/tree/powers/product-development` |

To install from a local clone instead, clone the `powers` branch and choose "Import power from a folder", picking the power's folder, for example `skills-powers/storytelling`:

```sh
git clone -b powers https://github.com/nikovirtala/skills skills-powers
```

The skills then load as `plugin::<power>::skill::<skill>`, for example `plugin::storytelling::skill::story-writing`. Kiro offers an installed power's skills in every chat and picks one by its description; the keywords help you find the power. The plugin with every skill is a Claude plugin only, and error-logging and writing-skills are in no power: install them with the skills CLI below.

No skill is in both powers today. If a skill is ever in two installed powers, Kiro keeps both copies, each under its own power's prefix, and the agent picks one.

### As an Antigravity plugin

The repository root has `.antigravity-plugin/plugin.json` using the native Antigravity plugin schema so you can install every skill as one plugin (`nikovirtala-skills`) directly from GitHub:

```sh
agy plugin install https://github.com/nikovirtala/skills
```

Antigravity reads `.antigravity-plugin/plugin.json` instead of `.mcp.json` or `AGENTS.md`, so none of this repository's own setup loads. The manifest points `skills` at `.` so no skill copies or symlinks live on `main`. Running `agy plugin validate .` reports expected multi-tool warnings for root files meant for other tools (such as `.mcp.json` and `AGENTS.md`).

If you want only one job plugin instead of every skill, clone the `powers` (or `claude-plugins`) branch and install that folder locally, or use the skills CLI below:

```sh
git clone -b powers https://github.com/nikovirtala/skills skills-powers
agy plugin install ./skills-powers/storytelling
```

Plugins installed locally with `agy plugin install` are not carried over to Antigravity Remote Agents sessions (use `.agents/skills/` in an attached repository or upload personal skills under **Plugins > Skills** instead). Remote Control sessions run on your own machine and do see locally installed plugins.

### With the skills CLI

The [`skills`](https://github.com/vercel-labs/skills) CLI installs the skills into other agents too, one at a time if you like. It requires Node.js 22.20 or later.

| To | Run |
| --- | --- |
| Choose skills and agents interactively, for this project | `npx skills add nikovirtala/skills` |
| Install for your user, in every project | `npx skills add nikovirtala/skills -g` |
| Install one skill to one agent | `npx skills add nikovirtala/skills --skill design-docs -a claude-code` |
| See the skills without installing them | `npx skills add nikovirtala/skills --list` |
| Check for new versions | `npx skills check` |
| Update all installed skills, or the ones you name | `npx skills update [skill...]` |

Add `-g` to `check` or `update` to cover only user-level skills, or `-p` for only project skills.

## Use in a repository

Point the repository's agents at the skills they should follow, in `AGENTS.md` (or `CLAUDE.md`), so every agent working there uses the same ones whether or not it has them installed. Start from the table of the plugin whose job the repository does: copy it into `AGENTS.md`, keep the rows of the skills the repository uses, and tailor each "Use when" line to the repository's own work, for example `Writing or reviewing pages under docs/`.

### storytelling

```markdown
These skills are read where they live, in [nikovirtala/skills](https://github.com/nikovirtala/skills), not copied here. Read the skill's `SKILL.md` before the work it covers, and follow it.

| Skill | Path in nikovirtala/skills | Use when |
| --- | --- | --- |
| story-writing | `story-writing/SKILL.md` | Writing or reviewing a story, a post or a talk, in the voice described in `docs/voice.md` |
| voice-file | `voice-file/SKILL.md` | After a post is published, or when the author edits a draft's voice or states a writing rule: updating `docs/voice.md` |
```

### product-development

```markdown
These skills are read where they live, in [nikovirtala/skills](https://github.com/nikovirtala/skills), not copied here. Read the skill's `SKILL.md` before the work it covers, and follow it.

| Skill | Path in nikovirtala/skills | Use when |
| --- | --- | --- |
| product-visions | `product-visions/SKILL.md` | Deciding why a product should exist, working backwards from the customer |
| design-docs | `design-docs/SKILL.md` | Designing a change: a problem whose solution isn't obvious |
| plan-work | `plan-work/SKILL.md` | Turning a design into phases and tasks, recorded as issues |
| documentation | `documentation/SKILL.md` | Writing or reviewing pages under `docs/` |
| coding-agent-feature-prompts | `coding-agent-feature-prompts/SKILL.md` | Choosing the next feature and writing the prompt for a coding agent |
| design-agent-prompts | `design-agent-prompts/SKILL.md` | Choosing the next piece of visual design work and writing its prompt |
| code-review | `code-review/SKILL.md` | Reviewing a pull request, or before saying that a coding agent's work is ready to merge |
```

### Beyond the plugins

error-logging and writing-skills are in no job plugin. A repository that uses one adds its row to either table:

```markdown
| error-logging | `error-logging/SKILL.md` | Handling or logging an error, or wrapping, rethrowing or catching one |
| writing-skills | `writing-skills/SKILL.md` | Writing, testing or fixing a skill, or finding out why one doesn't trigger |
```

A repository that publishes stories also names its voice file, which the story-writing skill reads for how the author sounds:

```markdown
Stories follow the story-writing skill from https://github.com/nikovirtala/skills, in the voice described in docs/voice.md. After a post is published, or when the author edits a draft's voice, update docs/voice.md with the voice-file skill.
```

Name only the skills the repository uses. Installed skills load without the pointer.

## Add a skill

Add a folder at the root with a `SKILL.md` whose front matter `name` is the folder name and whose `description` says when to use the skill. Then list it above, add it to `plugins.json`, in a plugin's `skills` or in `standalone`, and run `node scripts/build-plugins.mjs` to rebuild `.claude-plugin/marketplace.json` and `.antigravity-plugin/plugin.json`. `node --test` checks all of this, and CI runs it with the Markdown lint on every pull request.

## Plans and decisions

Work on this repository follows designs in [docs/design](docs/design/) and plans in [docs/plan](docs/plan/), tracked with issues; decisions are kept with adr. The [plugins plan](docs/plan/plugins.md) builds the job plugins and Kiro powers. The [plan says how to open its delivery board](docs/plan/plugins.md#the-board).
