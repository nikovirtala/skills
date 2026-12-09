# Say what a client target means as evidence

## Goal
Define how a client named in evals/scope.json (claude.ai, Kiro) is proved, or that results for it are labelled unmeasured.

## Notes
Scope takes target models and clients (SC-47), and the routing example targets Claude Code and claude.ai. But the release tier is per model, and Route it needs Claude Code's CLI, so nothing measures a skill on claude.ai or in Kiro. SC-35 already handles the similar case of running without subagents by labelling results unmeasured and naming what was skipped.

## Done when
The design says, for each client in scope.json, what evidence a proof or trigger eval gives for it, and labels a client with no measurement unmeasured in reports and checker output, with a requirement for it. The design-docs check and markdownlint pass.
