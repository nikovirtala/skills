# Add .antigravity-plugin/plugin.json so agy plugin install works from the repo root

## Goal
Add `.antigravity-plugin/plugin.json` at the repository root (generated from `plugins.json` by `scripts/build-plugins.mjs` or kept in sync by tests) so `agy plugin install https://github.com/nikovirtala/skills` detects the plugin and loads the root skills, and document Antigravity installation and Remote Agents caveats in `README.md`.

## Notes
Implements Option 1 (root manifest with native `skills` field) while keeping `main` free of skill copies and symlinks. `agy` CLI is not installed in this VM, so local `agy plugin validate` / `agy plugin install` / `agy plugin list --json` verification must be run in an environment with `agy`.

## Done when
- `.antigravity-plugin/plugin.json` exists and matches the Antigravity v1 schema (`https://antigravity.google/schemas/v1/plugin.json`) with `name: "nikovirtala-skills"` and `skills: ["."]`.
- `node --test` passes, including new checks for `.antigravity-plugin/plugin.json`.
- `npx --yes markdownlint-cli2@0.24.2` passes.
- `README.md` documents how to install with `agy plugin install https://github.com/nikovirtala/skills` and notes that locally installed `agy` plugins are not available on Remote Agents.
