# Phase 1: Plugins in Claude

## Goal
Define the plugins once in plugins.json and build the Claude marketplace from it: storytelling and product-development install beside the existing plugin with every skill, the README says how to install each plugin and each skill alone, and tests keep it all in step. Needs nothing from Phase 0, so it runs beside it.

## Notes
Design: The plugins file, The Claude marketplace, The README.

## Done when
In Claude Code, `/plugin install storytelling@nikovirtala-skills` and `/plugin install product-development@nikovirtala-skills` load their skills as storytelling:<skill> and product-development:<skill>, `/plugin install nikovirtala@nikovirtala-skills` still loads all nine, `npx skills add nikovirtala/skills --list` lists the nine skills once each, and CI is green.
