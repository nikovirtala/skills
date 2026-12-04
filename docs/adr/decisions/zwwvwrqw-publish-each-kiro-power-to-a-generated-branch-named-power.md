# Publish each Kiro power to a generated branch named power-<name>, with its skills copied

## Context
The plugins design left open where the Kiro powers live (design question Q-4). It preferred powers/<name>/ on main, with each skill a symlink to its root folder (PL-16), and kept as fallback a branch per power written by CI, power/<name>, with the skills copied (PL-17). The spike in task 0.2 (issue 68w44fz3) tested both in Kiro.

Kiro does not follow the symlinks. Installed from a repository URL, Kiro clones the repository and copies the power folder into ~/.kiro/powers/installed/<name>, and the copy has an empty skills/ folder: the links are dropped. Installed from a local folder, the links are rewritten as absolute links into the folder, but kiro-cli lists no skills behind them and cannot load them.

The same power with the skills copied as real folders installs from a URL in the IDE. Its Powers panel lists the skills, the installed copies are byte-identical to the root folders, and the CLI loads them in a chat.

Kiro takes only the path segment after tree/ in the URL as the branch name. A branch whose name has a slash, such as plugins/0.1-kiro-test, fails with 'Failed to clone repository: Could not find plugins.' The design's power/<name> would fail the same way.

## Decision
Each power is published by CI, on every push to main, to its own branch power-<name> (for example power-storytelling). The branch holds the power at its root: plugin.json and each of the plugin's skills under skills/<skill>/, copied byte for byte from the root folder. The branches hold only generated content, are force-pushed and are never edited by hand. Nothing for the powers is committed to main: no powers/ folder and no symlinks. A power installs from https://github.com/nikovirtala/skills/tree/power-<name>.

## Scope
The build in scripts/build-plugins.mjs, the CI workflow that publishes the powers (task 2.3), the README's Kiro install instructions, and the design's PL-7, PL-11, PL-16, PL-17 and PL-18.

## Consequences
PL-17 applies with the branch name power-<name> instead of power/<name>; PL-16 and task 2.2 (powers on main) are obsolete. PL-18, the markdownlint ignore of powers/**, is not needed, because main has no powers/ folder. A change to a skill reaches Kiro users only after CI publishes, so a failed publish shows as a failed CI run on main. Two installed powers that hold the same skill keep both copies under their own plugin prefix, plugin::<plugin>::skill::<skill>, with no warning, and the agent picks one (Q-8). The README names the plugins that overlap. If Kiro later follows symlinks in a power, this decision can be revisited for PL-16. Both findings, dropped links and the slash in a branch name, are reported to the Kiro team.
