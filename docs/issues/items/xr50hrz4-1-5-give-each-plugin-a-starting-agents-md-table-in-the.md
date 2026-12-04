# 1.5 Give each plugin a starting AGENTS.md table in the README

## Goal
Add to the README one hand-written table per plugin, with each skill's path in this repository and a short Use when line, and a sentence telling repositories to copy it and tailor the rows. Add a test that each table lists exactly its plugin's skills.

## Notes
Requirements PL-20, PL-21. Decision phhf09wb. Design: The README.

## Done when
The README has a table for storytelling and one for product-development, in the shape the seven repositories use. node --test passes, and a run with a skill removed from one table fails (PL-21).
