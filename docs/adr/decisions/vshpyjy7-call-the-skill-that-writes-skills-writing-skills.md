# Call the skill that writes skills writing-skills

## Context
The writing-skills design (docs/design/writing-skills.md) replaces Anthropic's skill-creator with a skill in this repository, which needs a name (design question Q-1). Anthropic's skill authoring best practices suggest gerund names such as processing-pdfs; the other skills here mix noun phrases, activities and an instruction.

## Decision
The skill is called writing-skills.

## Scope
The skill's folder and the name in its SKILL.md, plugins.json, the README tables and docs/design/writing-skills.md.

## Consequences
The name says what the skill does and leaves room for a writing-* family if the other skills are renamed, which would be a separate decision. obra/superpowers has a skill of the same name: installed on their own into one skills folder, the two would clash, while plugin installs keep them apart by prefix.
