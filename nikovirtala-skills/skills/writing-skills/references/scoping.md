# Scoping a skill

Read this at the first stage, before any case or line of the skill exists. It ends with `evals/scope.json` written, or with a reason the work belongs somewhere other than a skill.

## Is a skill the right container?

A skill loads only when its description matches the request, so it is the wrong home for knowledge every request needs. Check, in this order, and say so when one fits better:

| What it holds | Where it goes | Why |
| --- | --- | --- |
| Knowledge every task in the repository needs | AGENTS.md or CLAUDE.md | Always loaded: in Vercel's evals the pointer file reached 100% where the skill reached 53% |
| A rule that must hold every time | A hook, or a check in CI | Prose is skipped under pressure; a hook isn't |
| A deterministic step | A script, which a skill may call | A script does the same thing every time |
| Facts that change weekly | Memory, or a document the skill reads | A skill is versioned and proved; fast facts go stale in it |
| A procedure the model gets wrong, a team's format, a rule agents skip, a process the user starts | A skill | This is what skills are for |

If it isn't a skill, say which container fits and why, and stop.

## The type sets the defaults

| Type | Holds | Invoked by | Proved by |
| --- | --- | --- | --- |
| Capability | How to produce an output the model gets wrong | the model | Output assertions; the gap shrinks as models improve |
| Preference | A team's conventions and formats | the model | Fidelity assertions against the team's examples |
| Discipline | A rule agents skip under pressure (test first, verify before done) | the model, often with a hook | Pressure scenarios: cases that tempt the agent to skip the rule |
| Orchestration | A multi-step process the user starts | the user | Cases that invoke it by name; no trigger eval |

State the type you chose and the defaults it brings, so the user can correct both at once.

- For an orchestration skill, propose user invocation through a command or a pointer outside the skill. The skill itself keeps the specification's fields only, so it stays in the listing and may still fire unasked.
- For a rule that must always hold, propose a hook or a script over prose; a discipline skill can sit beside the hook to explain the rule.

## Targets: the user's to name

Ask: "Which models and clients must this skill work on? Or is it general-purpose?" Never choose for the user, and never add a model nobody named.

- **No targets**: a general-purpose skill, written for whichever model runs it. Each proof records the model that ran it, and those proofs are its evidence. It is rechecked on a new model when the user chooses.
- **Target models**: the skill is held to each. A release needs a verdict on each target model at the current hashes: 30 runs per model.
- **Target clients**: a client is evidence only where a run happened. Claude Code measures proofs and triggering; Cowork, which has subagents, measures proofs; claude.ai and Kiro measure neither, and are reported unmeasured.

## Tools

Ask what the skill needs to do its job: write files, edit them, run its scripts. List those tools in `scope.json` (`"tools": ["Write", "Edit", "Bash(node *)"]`); every proof grants them, and a case that should leave a file or run a script is graded on doing it, not on proposing it.

## Neighbours

Triggering depends on the skills beside it. Ask which skills the user has installed where this one will live. Without an answer, the trigger eval uses the skill's sibling folders. List them in `scope.json` when they live elsewhere.

## Done

`evals/scope.json` exists with the type, invocation, the targets the user named (or none), the tools, and when needed the neighbours. See `cases.md` for its format.
