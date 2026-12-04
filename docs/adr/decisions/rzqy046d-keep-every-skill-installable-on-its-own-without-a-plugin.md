# Keep every skill installable on its own, without a plugin

## Context
Plugins add a way to install skills together. Seven repositories read the generic skills from this repository's root through AGENTS.md pointers, and the skills CLI installs them one at a time.

## Decision
Every skill in this repository stays installable on its own, without the plugin wrapper: readable at <skill>/SKILL.md at the repository root and installable alone with the skills CLI. No skill depends on a plugin: no plugin-only variables and no plugin-prefixed skill names.

## Scope
Every skill folder at the repository root, plugins.json and the build that turns it into plugins.

## Consequences
A plugin is never the only way to get a skill, and the pointers keep working. A skill names another skill only as a next step or an option, which review checks, while node --test checks the plugin-only variables and prefixed names.
