# Skills

- `coding-agent-feature-prompts`: choose the next feature and write the prompt for a coding agent.
- `design-agent-prompts`: choose the next piece of design work on a UI and write the prompt for a coding agent.
- `design-docs`: write and review design docs: trade-offs, marked requirements, worked examples and open questions that end as decisions.
- `documentation`: write and review documentation one page at a time, in the four kinds of Diátaxis, citing the records it rests on.
- `error-logging`: make sure no error loses its source: what every failure log keeps, one module per language that keeps it, and the lint rules, guard scan and tests that refuse the rest.
- `plan-work`: turn a design into phases, gates and one-pull-request tasks, recorded as issues, with a generated delivery board.
- `product-visions`: write and review a product vision, working backwards from the customer, with a press release and FAQ.
- `story-writing`: find the story before the prose, then write a true story or a talk in the author's own voice.
- `voice-file`: build and keep current the voice file that records how an author writes, learning from their writing, rules and edits.

## Use in a repository

Point the repository's agents at the skills they should follow, in `AGENTS.md` (or `CLAUDE.md`), so every agent working there uses the same ones whether or not it has them installed:

```markdown
Design docs follow the design-docs skill, documentation the documentation skill, plans the plan-work skill, and error handling and logging the error-logging skill, from https://github.com/nikovirtala/skills. Read the skill's SKILL.md before writing or reviewing one.
```

A repository that publishes stories also names its voice file, which the story-writing skill reads for how the author sounds:

```markdown
Stories follow the story-writing skill from https://github.com/nikovirtala/skills, in the voice described in docs/voice.md. After a post is published, or when the author edits a draft's voice, update docs/voice.md with the voice-file skill.
```

Name only the skills the repository uses. Installing them (below) makes them load without the pointer.

## Install

Install with the [`skills`](https://github.com/vercel-labs/skills) CLI. It requires Node.js 22.20 or later.

Run this from your project to choose skills and agents interactively:

```sh
npx skills add nikovirtala/skills
```

Skills install to the current project by default. Add `-g` to install them for your user, so that they are available in all projects:

```sh
npx skills add nikovirtala/skills -g
```

To install one skill to one agent:

```sh
npx skills add nikovirtala/skills --skill coding-agent-feature-prompts -a claude-code
```

To see the skills in this repository without installing them:

```sh
npx skills add nikovirtala/skills --list
```

## Update

Check for new versions:

```sh
npx skills check
```

Update all installed skills, or name the skills to update:

```sh
npx skills update
npx skills update coding-agent-feature-prompts
```

Add `-g` to update only user-level skills, or `-p` to update only project skills.
