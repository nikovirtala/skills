# Keep the plugin with every skill and name it nikovirtala-skills

## Context
The Claude marketplace has one plugin, nikovirtala, that installs every skill, and its skill names (nikovirtala:design-docs) are in use. The plugins design adds the storytelling and product-development plugins beside it (design question Q-2). It is also the only Claude plugin that carries error-logging, which is in no other plugin.

## Decision
The plugin with every skill stays, built from every skill in plugins.json, standalone ones included, and it is renamed from nikovirtala to nikovirtala-skills, the name of the repository and the marketplace.

## Scope
The plugin entry in .claude-plugin/marketplace.json, the build that writes it, its test and the README's install instructions.

## Consequences
A new skill is always in at least one Claude plugin, as the marketplace test guarantees today. The skills load as nikovirtala-skills:<skill> and install as nikovirtala-skills@nikovirtala-skills, so existing installs of nikovirtala reinstall once under the new name. Installing it beside a job plugin gives the shared skills twice, under two prefixes, so the README says to install one or the other. It stays a Claude plugin only; a Kiro power with every skill is rejected in the design because its keywords would match almost every conversation.
