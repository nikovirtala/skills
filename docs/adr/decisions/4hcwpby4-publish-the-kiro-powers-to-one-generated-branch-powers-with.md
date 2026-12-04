# Publish the Kiro powers to one generated branch, powers, with a folder per power and its skills copied

## Context
The plugins design left open where the Kiro powers live (design question Q-4). It preferred powers/<name>/ on main, with each skill a symlink to its root folder (PL-16), and kept as fallback a branch per power written by CI, power/<name>, with the skills copied (PL-17). The spike in task 0.2 (issue 68w44fz3) tested both in the Kiro IDE and in kiro-cli 3.7.1.

Kiro does not follow the symlinks. Installed from a repository URL, Kiro clones the repository and copies the power folder into ~/.kiro/powers/installed/<name>, and the copy has an empty skills/ folder: the links are dropped. Installed from a local folder, the links are rewritten as absolute links, but kiro-cli lists no skills behind them.

Kiro takes only the path segment after tree/ in the URL as the branch name. A branch whose name has a slash, such as plugins/0.1-kiro-test or the design's power/<name>, fails with 'Failed to clone repository: Could not find plugins.'

Kiro names an installed power after the last segment of the URL path, not after the name in plugin.json. A power at the root of branch power-storytelling installed as skills, the repository's name, and a second power at the root of power-product-development could not install beside it.

One branch, kiro-powers-test, with storytelling/ and product-development/ at its root, each holding plugin.json and its skills copied, installs both powers from tree/kiro-powers-test/<name>. They install under their own names, the Powers panel lists 2 and 6 skills, and every installed skill is byte-identical to its root folder. The Powers panel shows no version.

## Decision
CI publishes the powers, on every push to main, to one branch, powers. At its root the branch has one folder per plugin in plugins.json, named after the plugin, holding plugin.json and each of the plugin's skills under skills/<skill>/, copied byte for byte from the root folder. The branch holds only generated content, is force-pushed, and is never edited by hand. Nothing for the powers is committed to main: no powers/ folder and no symlinks. A power installs from https://github.com/nikovirtala/skills/tree/powers/<name>.

## Scope
The build in scripts/build-plugins.mjs, the CI workflow that publishes the powers (task 2.3), the README's Kiro install instructions, and the design's PL-7, PL-11, PL-16, PL-17 and PL-18.

## Consequences
This replaces PL-17's branch per power, power/<name>, with one branch, powers; PL-16 and task 2.2 (powers on main) are obsolete. PL-18, the markdownlint ignore of powers/**, is not needed, because main has no powers/ folder. A power's folder name and its plugins.json name must be the same, because Kiro names the power after the folder. A change to a skill reaches Kiro users only after CI publishes, so a failed publish shows as a failed CI run on main. Two installed powers that hold the same skill keep both copies under their own plugin prefix, plugin::<plugin>::skill::<skill>, with no warning, and the agent picks one (Q-8); the README names the plugins that overlap. The Powers panel shows no version, which matches decision 9rp8rc7v's assumption that a missed bump is cosmetic. If Kiro later follows symlinks in a power, this can be revisited for PL-16. Three findings go to the Kiro team: links dropped on a URL install, a slash in a branch name breaking the URL, and a power named after the URL rather than its plugin.json.
