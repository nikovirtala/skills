# Let a skill be in any number of plugins

## Context
The plugins design composes plugins from the skills in this repository. Splitting the skills so that each belongs to one plugin would force a choice wherever a skill serves two jobs, such as design-agent-prompts for products and for stories.

## Decision
A plugin lists skills; it does not own them. Any number of plugins may list the same skill, and every plugin gets it from the same folder at the repository root.

## Scope
plugins.json, the Claude marketplace entries and the Kiro powers built from it.

## Consequences
Plugins can be composed for each job without moving or copying skills. Installing two plugins that share a skill installs it twice: Claude Code keeps the two apart by prefix, and what Kiro does is tested by design question Q-8.
