# Keep built skills to the specification's frontmatter fields

## Context
Some clients read frontmatter the Agent Skills specification does not define, such as Claude Code's disable-model-invocation, which makes a skill user-only (design question Q-8). Upstream's validator rejects such fields, whether claude.ai, Kiro and the skills CLI accept them is unchecked, every skill here uses only name and description, and decision rzqy046d keeps every skill installable on its own.

## Decision
Skills that writing-skills builds carry only the specification's fields, with no client-specific frontmatter. User invocation, where wanted, comes from a command or pointer outside the skill.

## Scope
writing-skills' checker and writing rules, its Route it options, and design requirements SC-15 and SC-36.

## Consequences
Built skills install alike in every client, with no spike needed. Claude Code's user-only mode goes unused, so an orchestration skill stays in the skill listing and can occasionally fire unasked.
