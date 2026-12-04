# Keep design-agent-prompts in product-development only

## Context
design-agent-prompts is in the product-development plugin. from-mirror-to-map uses it beside story-writing and voice-file, and the blog beside both plugins' skills; both are story sites with a designed page. The storytelling plugin is about writing true stories, blog posts and talks (design question Q-9).

## Decision
design-agent-prompts stays in product-development and is not added to storytelling.

## Scope
The storytelling and product-development entries in plugins.json.

## Consequences
storytelling stays about the words, and installing both plugins gives no skill twice. A story site that wants visual design prompts installs design-agent-prompts on its own or with product-development. If more story sites want the same set, a plugin of their own is the place for it, not a wider storytelling.
