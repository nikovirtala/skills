# 2.2 Keep the powers on main with symlinked skills

## Goal
If 0.2's decision chose PL-16: the build writes powers/<name>/plugin.json and skills/<skill> symlinks to the root folders, a test keeps them in step with plugins.json, and .markdownlint-cli2.jsonc ignores powers/**.

## Notes
Requirements PL-7, PL-11, PL-16, PL-18. Design: Publishing, EX-build, EX-shared.

## Done when
powers/storytelling/ holds plugin.json and a skills/ folder with exactly two symlinks, as in EX-build. node --test passes and fails, in a run the pull request shows, when a power folder differs from what plugins.json produces or a link points outside the repository (PL-16), or a regular file appears under powers/*/skills (PL-11). markdownlint lints the same number of files as before, and `npx skills add nikovirtala/skills --list` still lists nine skills once each. If 0.2 chose PL-17, this issue is closed as obsolete.
