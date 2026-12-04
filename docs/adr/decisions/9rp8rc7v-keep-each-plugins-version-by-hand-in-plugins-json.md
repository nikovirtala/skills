# Keep each plugin's version by hand in plugins.json

## Context
Kiro's Create page requires a version in a power's plugin.json. Kiro's install page says an update refreshes the power from the remote repository and applies the latest version; it documents no comparing or pinning of versions, so the version informs the people reading the Powers panel. The plugins design had considered deriving it from a content hash or from git history (design question Q-5).

## Decision
Each plugin has a version in plugins.json, kept by hand and bumped when the plugin's skills or entry change. The build copies it into the power's plugin.json.

## Scope
plugins.json, the build that writes each power's plugin.json, and review of pull requests that change a plugin.

## Consequences
No stored hashes or history counting. A missed bump is only cosmetic as long as Kiro updates from the repository whatever the version says; the spike for design question Q-4 notes whether Kiro shows or compares it, and if it does, this decision is revisited.
