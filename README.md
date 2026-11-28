# Skills

- `coding-agent-feature-prompts`: choose the next feature and write the prompt for a coding agent.
- `design-agent-prompts`: choose the next piece of design work on a UI and write the prompt for a coding agent.
- `plan-work`: turn a design into phases, gates and one-pull-request tasks, recorded as issues, with a generated delivery board.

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
