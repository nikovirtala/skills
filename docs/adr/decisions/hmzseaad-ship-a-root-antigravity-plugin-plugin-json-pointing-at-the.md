# Ship a root .antigravity-plugin/plugin.json pointing at the root skills

## Context
Running `agy plugin install https://github.com/nikovirtala/skills` fails with `could not detect plugin structure` because `main` has no plugin manifest at the root, its skills sit at `<skill>/SKILL.md` instead of under `skills/`, and Antigravity does not consume `.claude-plugin/marketplace.json` or custom GitHub marketplace catalogs. The repository keeps one copy of each skill at the root with no copies or symlinks committed to `main` (decisions rzqy046d, 4hcwpby4, mrxaqsv2), and its root `.mcp.json` holds the `adr` and `issues` servers of this repository itself.

## Decision
Ship `.antigravity-plugin/plugin.json` on `main` (generated with no copies and no symlinks) using the native Antigravity plugin schema (`https://antigravity.google/schemas/v1/plugin.json`), named `nikovirtala-skills`, with `"skills": ["."]` so Antigravity discovers the skill folders at the repository root in one bundle. Do not declare an `agent-plugins.org` `$schema` here, because Antigravity ignores the native `skills` field when it does. Keep the Claude plugins on the `claude-plugins` branch (mrxaqsv2) and the Kiro powers on the `powers` branch (4hcwpby4) unchanged. Antigravity loads MCP servers only from `mcp_config.json` and rules only from `rules/`, so the root `.mcp.json` and `AGENTS.md` are ignored by the plugin loader. Open question to verify with the `agy` CLI (not installed in this environment): confirm whether `agy plugin validate .` and `agy plugin install` load all 11 root skills with `"skills": ["."]` without picking up nested `SKILL.md` files under `writing-skills/evals/` or `tests/fixtures/`.

## Scope
.antigravity-plugin/plugin.json, scripts/build-plugins.mjs, tests/antigravity.test.mjs, tests/marketplace.test.mjs, and the Antigravity install section in README.md.

## Consequences
One command (`agy plugin install https://github.com/nikovirtala/skills`) works for local Antigravity CLI, App, and IDE installs without moving skills or committing duplicates on `main`. It exposes all skills as one bundle (`nikovirtala-skills`) rather than separate job plugins; users who want individual job bundles can clone the `powers` or `claude-plugins` branch or use `npx skills add`. Antigravity Remote Agents do not carry over locally installed `agy` plugins (only attached-repo `.agents/skills/`, uploaded personal skills, and curated Marketplace plugins). Running `agy plugin validate .` will emit expected multi-tool warnings for root files meant for other tools (`.mcp.json`, `AGENTS.md`).
