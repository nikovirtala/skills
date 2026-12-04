# Give each plugin a starting AGENTS.md table in the README

## Context
Seven repositories point at the generic skills from their AGENTS.md, each with its own table whose rows are tailored to the repository; the blog's story-writing row says "Writing or reviewing any side of a track". The plugins design does not generate those tables. A new repository copies its table from another, and nothing here says what a plugin's rows are or notices when its skills change (design question Q-6).

## Decision
The README carries one table per plugin, written by hand, with each skill's path and a short "Use when" line, for a repository to copy and then tailor. A test checks that each table lists exactly its plugin's skills. Tables are tailored case by case rather than every repository being forced into one model.

## Scope
README.md and its test, and the AGENTS.md tables of repositories that start from it.

## Consequences
A new repository starts from a current table, and a change to a plugin's skills cannot leave its table behind. The "Use when" lines are kept by hand, so their wording can drift from the skills' descriptions; the test checks only which skills are listed.
