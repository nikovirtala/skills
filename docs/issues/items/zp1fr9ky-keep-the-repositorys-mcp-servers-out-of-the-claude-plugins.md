# Keep the repository's MCP servers out of the Claude plugins

## Goal
Stop the marketplace's plugins from carrying the adr and issues MCP servers. These belong to this repository's own development setup in .mcp.json.

## Notes
Every marketplace entry has source ./, so Claude Code reads the repository root as the plugin and picks up the root .mcp.json. `claude plugin details` shows 'MCP servers (2) adr, issues' for storytelling and for the plugin with every skill, and it was the same for the old nikovirtala entry. A user who installs any plugin therefore gets two npx MCP servers that only matter when working on this repository. Found while doing 3.1. One possible fix is to declare the entry's MCP servers explicitly as empty, if Claude honours that with strict false; check the plugin-marketplaces docs before choosing.

## Done when
`claude plugin details` shows MCP servers (0) for storytelling, product-development and nikovirtala-skills. The repository's own .mcp.json still works for sessions in this repository. A test in tests/marketplace.test.mjs fails if an entry would carry the root .mcp.json.
