# Put product-visions in product-development and keep error-logging in no plugin

## Context
The plugins design groups the generic skills into the storytelling and product-development plugins. No repository's AGENTS.md lists product-visions or error-logging, so their place was open (design question Q-1).

## Decision
product-visions is in the product-development plugin, because an accepted vision is an input to design. error-logging is in no plugin; plugins.json lists it under standalone.

## Scope
plugins.json and the plugins built from it: the Claude marketplace entries and the Kiro powers.

## Consequences
Installing product-development brings the vision skill with the design and planning skills. error-logging is installed only on its own, through the pointer tables, the skills CLI or the nikovirtala plugin while it stays.
