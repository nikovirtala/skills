# 2.3 Publish each power to its own branch

## Goal
If 0.2's decision chose PL-17: a workflow in .github/workflows/ builds each power with its skills copied and force-pushes it to branch power/<name> on every push to main.

## Notes
Requirements PL-7, PL-17. Design: Publishing, Cross-cutting concerns (Security). Branch protection needs repository settings only Niko can change.

## Done when
A workflow run on main shows the push of power/storytelling and power/product-development, and each branch holds plugin.json and byte-identical copies of its skills and nothing else, as EX-build's fallback describes. Pushes to power/* by anyone but the workflow are refused (branch protection, set by Niko). If 0.2 chose PL-16, this issue is closed as obsolete.
