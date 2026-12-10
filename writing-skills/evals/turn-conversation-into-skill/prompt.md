---
description: "Scope and Find the gap from a conversation. Guards SC-9 (cases and a baseline run before the body) and SC-39 (assertions before runs)."
max_turns: 30
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Agent, TodoWrite, Write, Edit, Bash]
---

Here's what we just did, roughly:

me: can you write release notes for 2.3 from the PRs merged since 2.2?
you: (listed 14 PRs, grouped them by component, dropped the JIRA ids, put the breaking change first)
me: no, the payments PRs go under "Billing", not "Payments", and drop the dependabot ones entirely
you: (fixed it)
me: and the breaking change needs a migration note under it
you: (added it)

turn this conversation into a skill so I don't have to explain all that again next time. it's just for me, on whatever model I happen to use, so no target models. go ahead and build it here.
