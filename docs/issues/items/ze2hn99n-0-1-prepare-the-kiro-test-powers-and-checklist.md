# 0.1 Prepare the Kiro test powers and checklist

## Goal
Push a branch, plugins/0.1-kiro-test, that holds hand-made test powers and a checklist, for 0.2 and 0.3 to run in Kiro. The branch is never merged.

## Notes
Design: The Kiro power, Publishing, A skill in several plugins. Questions Q-3, Q-4, Q-8.

## Done when
The branch holds powers/storytelling/ and powers/product-development/, each a plugin.json with the design's draft keywords and version 1.0.0 and skills/<skill> symlinks into the root folders, and powers/overlap-test/, a plugin.json with design-agent-prompts as a symlink, also listed by product-development. `ls -l powers/*/skills` shows every link resolving to a root skill folder. docs/plan/plugins-kiro-test.md lists each step of 0.2 and 0.3 with the exact URL or folder, the ask to type and what to note, including whether Kiro shows or compares a power's version.
