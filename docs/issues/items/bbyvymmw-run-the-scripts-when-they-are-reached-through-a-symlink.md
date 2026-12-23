# Run the scripts when they are reached through a symlink

## Goal
A skill's scripts do their work however they are reached, and never report success without having run.

## Notes
Ten scripts decide whether to run with `resolve(process.argv[1]) === fileURLToPath(import.meta.url)`. Through a symlink the first is the link's path and the second the real one, so `main()` never runs: nothing is printed and the exit code is 0. In CI that is a check that always passes.

It happens in ordinary use: the README installs with `npx skills add`, and installing for several agents at once can leave one agent's copy as a symlink to another's.

Shown on main at a2c0796 with a page that has a broken link: `check-sources.mjs` exits 1 when called directly, and prints nothing and exits 0 through a symlinked `documentation` folder. `check-design.mjs` does the same.

The line is in design-docs/scripts/check-design.mjs, documentation/scripts/check-sources.mjs, story-writing/scripts/check-quotes.mjs, plan-work/board/build-board.mjs, and in writing-skills/scripts: check-skill, improve-description, trigger-eval, aggregate-benchmark, package-skill and generate-report. scripts/build-plugins.mjs compares without `resolve`, with the same effect.

A direction: compare with `realpathSync(process.argv[1])`. Found by a review run of #20.

## Done when
- Every script listed above runs when it is called through a symlinked folder.
- A test starts each one through a symlink and fails if it prints nothing.
- The version of each plugin whose skill changes goes up (PL-12).
