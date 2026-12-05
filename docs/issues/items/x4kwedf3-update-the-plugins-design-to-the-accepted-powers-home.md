# Update the plugins design to the accepted powers home

## Goal
Bring docs/design/plugins.md in line with decision 4hcwpby4. The powers are built by CI onto one generated branch, powers, with a folder per plugin and the skills copied. They are not on main with symlinks, and not on power/<name> branches.

## Notes
These parts still describe the options the spike ruled out: PL-7 (symlink or copy), PL-11 (a power on main holds only plugin.json and symlinks), PL-16 (powers on main), PL-17 (power/<name> branches), PL-18 (the markdownlint ignore of powers/**), the Overview, 'The Kiro power', 'Publishing', EX-build's power half, EX-shared's power half, and the open-questions paragraph on Q-3, Q-4 and Q-8. Findings from task 0.2: Kiro drops symlinked skills, a slash in a branch name breaks the install URL, and a power is named after the last URL segment. From 0.3: keywords do not gate activation.

## Done when
The design describes one powers branch with <name>/plugin.json and <name>/skills/<skill>/ copied, installed from tree/powers/<name>. PL-16 and PL-18 are removed or marked as not taken, with the reason. The keyword text says that keywords help users find a power and do not gate activation. markdownlint and the design-docs check pass.
