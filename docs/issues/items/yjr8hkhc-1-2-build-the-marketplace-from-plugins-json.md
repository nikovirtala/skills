# 1.2 Build the marketplace from plugins.json

## Goal
Add scripts/build-plugins.mjs, which rewrites the plugins array of .claude-plugin/marketplace.json: one entry per plugin (source ./, strict false, its skills) and the entry with every skill, still named nikovirtala until 3.1. Replace the one-plugin tests in tests/marketplace.test.mjs with the PL-6 check.

## Notes
Requirements PL-4, PL-5, PL-6. Decision 68tc737r (the entry with every skill stays). Design: The Claude marketplace, EX-build.

## Done when
marketplace.json gains the storytelling and product-development entries, with the nikovirtala entry unchanged. node --test passes and fails, in a run the pull request shows, when plugins.json changes without a rebuild (PL-6). A test shows the build writes nothing under any skill folder (PL-4). The storytelling entry matches EX-build.
