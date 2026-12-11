# Skip ignored folders in the PL-4 marketplace build test

## Goal
tests/marketplace.test.mjs PL-4 copies the whole working tree except .git and node_modules, so it also copies gitignored folders such as <skill>-workspace/. writing-skills seals each eval run's files there (mode 000), and the copy then fails with EACCES, so node --test fails on any checkout with a sealed eval workspace.

## Notes
Found on 2026-12-11 while building code-review: with code-review-workspace/ present, PL-4 fails with EACCES in cpSync; with it moved aside, all 8 marketplace tests pass. The filter is at tests/marketplace.test.mjs:78. Copying only tracked files (git ls-files) or also skipping *-workspace would fix it.

## Done when
- node --test passes with a sealed <skill>-workspace/ folder present beside a skill.
- PL-4 still fails when the build writes any file other than marketplace.json.
