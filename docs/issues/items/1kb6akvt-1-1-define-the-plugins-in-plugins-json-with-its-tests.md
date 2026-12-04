# 1.1 Define the plugins in plugins.json, with its tests

## Goal
Add plugins.json at the root with storytelling, product-development (each version 1.0.0, with the design's draft keywords) and error-logging under standalone, and tests/plugins.test.mjs for PL-1, PL-2, PL-8 and PL-9.

## Notes
Requirements PL-1, PL-2, PL-8, PL-9; PL-12 is kept by review. Decisions 9hnrec60, cndemsk5, a7refkea, 9rp8rc7v. Design: The plugins file, EX-new-skill.

## Done when
node --test passes, with tests for every field of PL-1, for every skill folder appearing in a plugin or in standalone but not both (PL-2), for five to seven keywords per plugin (PL-8) and no keyword in two plugins (PL-9). The pull request shows a run with a skill left out of plugins.json failing with the message of EX-new-skill.
