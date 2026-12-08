# Adopt the per-case verdict rule without a stability spike

## Context
The writing-skills design proves a skill with 5 cases and 3 runs per configuration, counting a case a win or a loss only when the two sides differ by at least T = max(2, ⌈0.2 × assertions × runs⌉) passes. Whether 3 runs give a stable verdict was open (design question Q-4); the spikes that could answer it cost 90 to 600 runs.

## Decision
The rule is adopted as designed, with no stability spike.

## Scope
writing-skills' verdict step (aggregate-benchmark.mjs), its proof and release tiers, and design requirements SC-17 and SC-19.

## Consequences
Nothing is spent up front. Early verdicts go unreplicated, and nothing in the design would notice a noisy one, because reruns follow changes only: an accepted risk. If verdicts later look unreliable, resampling 9 runs per configuration on one skill, about 90 runs, is the cheapest measurement and also shows whether 5 runs would be enough.
