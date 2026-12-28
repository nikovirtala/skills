# Give each Claude plugin a folder of links to its skills, so that it carries no MCP server

## Context
Every marketplace entry had source ./, so Claude read the repository root as the plugin and loaded the root .mcp.json, which holds the adr and issues servers of this repository's own setup. claude plugin details showed MCP servers (2) for every plugin, and the Claude app warned that the plugin includes local MCP servers (issue zp1fr9ky). Tried with Claude Code 2.1.358: an entry with mcpServers {} and strict false still loads the root .mcp.json, and the docs say Claude loads .mcp.json at the plugin root first and then merges what the entry declares. A git-subdir source on the powers branch carries no MCP server, but plugin.json's version, which Kiro requires and 9rp8rc7v keeps by hand, then pins the Claude plugin, so an update would arrive only after a bump and not whenever main changes; the plugin with every skill would also need a folder on a branch of Kiro powers, and a pull request could not install it before the merge. Claude Code copies a plugin from a relative path inside the marketplace and replaces each symlink that points elsewhere in the marketplace with its target (host-marketplace docs, share files within a marketplace with symlinks).

## Decision
Each marketplace entry has source ./plugins/<name>, a folder that holds only skills/<skill>, a relative symlink to the skill's folder at the root. scripts/build-plugins.mjs writes the plugins/ folder together with marketplace.json, from plugins.json, and the entry has no version, so Claude takes main's commit as the version. No entry has source ./ and none may carry an MCP server or a hook; node --test checks it for every entry, and CI installs each plugin with the Claude Code CLI and checks that it lists its skills and no MCP server or hook.

## Scope
plugins/, the build in scripts/build-plugins.mjs, .claude-plugin/marketplace.json, tests/marketplace.test.mjs and the CI job that installs the plugins.

## Consequences
Skills stay in one copy at the root (rzqy046d, cndemsk5), and the repository's own .mcp.json is untouched. Updates reach Claude users with every change to main, as before. The links are committed to main, which 4hcwpby4 rules out only for the Kiro powers. A clone that cannot make symlinks, such as git on Windows without developer mode, gets text files in place of the links, and a marketplace added from it would load no skills. Whether the Claude app resolves the links when it syncs a marketplace is not documented, so the first sync in the app is checked by hand.
