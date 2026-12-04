# Track this repository's decisions with adr and its work with issues

## Context
The plugins design (docs/design/plugins.md) has open questions whose answers are decisions, and the design-docs skill says decisions leave the design and become ADRs. This repository had no decision log. The other repositories under github.com/nikovirtala track decisions with adr and work with issues, set up with init --setup.

## Decision
This repository tracks its decisions with adr and its work with issues, both set up with init --skill --setup at 0.10.0 for Claude Code and Kiro.

## Scope
docs/adr/, docs/issues/, AGENTS.md, .mcp.json, .claude/, .kiro/, .gitattributes and ark-setup.lock.

## Consequences
Answers to design questions are recorded and searchable, as in the other repositories. The repository that publishes skills now also holds adr's and issues' own skills under .claude/skills and .kiro/skills; the skills CLI and the marketplace must still list only the skills at the root, which is checked before merge.
