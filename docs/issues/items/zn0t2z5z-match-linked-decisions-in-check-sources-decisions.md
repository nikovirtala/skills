# Match linked decisions in check-sources --decisions

## Goal
`check-sources.mjs --decisions` refuses a page that links to a decision no longer in force, as it already does for a page that names it by number or id.

## Notes
`adr list --json` gives each decision's `body_path` relative to the repository (`docs/adr/decisions/…`), next to `root: "docs/adr"`. The script joins the two, so it looks for `docs/adr/docs/adr/decisions/…` and no linked decision ever matches.

Shown on main at a2c0796 with adr 0.12.0 and no index.md: a page that links to a withdrawn decision gets 0 errors and exit 0. The same page naming the decision by its id gets the error.

The index hides the bug where there is one, so it matters in the repositories without one, which is what `--decisions` is for. The tests hide it too: their fixture has `body_path: "decisions/…"`, which adr doesn't write. Found by a review run of #20.

## Done when
- With `--decisions` and no index, a page that links to a superseded, deprecated, rejected or withdrawn decision gets the error, and the successor is named where there is one.
- It works when the command runs from a subdirectory, or the message says that it has to run from the root.
- The test fixture is real `adr list --json` output.
- The version of the plugin that lists documentation goes up (PL-12).
