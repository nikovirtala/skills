# 1.3 Check that no skill depends on a plugin

## Goal
Add tests/standalone.test.mjs: no file in a skill folder uses ${CLAUDE_PLUGIN_ROOT} or ${PLUGIN_ROOT}, or names a skill with a plugin prefix (any plugin name in plugins.json, nikovirtala or nikovirtala-skills, followed by a colon and a skill name). Review every skill's references to other skills against PL-3.

## Notes
Requirements PL-3, PL-14, PL-15. Decision rzqy046d. Design: Requirements (the note under the table).

## Done when
node --test passes with the new test, and a run with a prefixed name added to a skill fails. The pull request lists each reference from one skill to another, with how it meets PL-3 (a next step, an option, or a fallback for when the other skill isn't installed). It shows `npx skills add nikovirtala/skills --list` listing the nine skills once each (PL-14).
