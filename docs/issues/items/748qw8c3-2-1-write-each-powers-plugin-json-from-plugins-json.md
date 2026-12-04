# 2.1 Write each power's plugin.json from plugins.json

## Goal
Set each plugin's keywords in plugins.json to the lists 0.3 recorded, and extend scripts/build-plugins.mjs to produce each power's plugin.json: $schema, name, version, description, author, keywords and repository.

## Notes
Requirements PL-7 (the manifest), PL-8, PL-9. Design: The Kiro power.

## Done when
node --test passes with a test that each generated plugin.json has the six fields Kiro requires and a name that meets the Agent Plugins rule, and that storytelling's plugin.json matches the design's example apart from the keywords 0.3 chose.
