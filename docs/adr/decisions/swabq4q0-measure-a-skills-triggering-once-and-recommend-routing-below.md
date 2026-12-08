# Measure a skill's triggering once and recommend routing below the plateau

## Context
writing-skills measures whether a model-invoked skill fires on its trigger queries (design question Q-6). As first designed it rewrote the description up to twice, tuning on a split and confirming on fresh queries, for up to 213 runs. The research found that rewording adds about 5 points of firing, a session-start hook about 47, and that indirect firing averaged 15%.

## Decision
A trigger eval measures the description once, as written to the design's rules: all 20 queries, 3 runs each, after a positive control, 63 runs. Below 0.6 recall writing-skills recommends routing through an AGENTS.md pointer, a hook or user invocation. A run is a miss after 6 tool calls or 120 seconds. Rewrites happen only when the user asks, at most two, on a split and confirmed on fresh queries.

## Scope
writing-skills' trigger-eval.mjs and Route it stage, and design requirements SC-29, SC-30, SC-41 and SC-42.

## Consequences
A trigger eval costs a third as many runs, and the roughly 5 points rewording could add are left unclaimed unless asked for. Most model-invoked skills will get a routing recommendation, which is where the evidence puts the gain.
