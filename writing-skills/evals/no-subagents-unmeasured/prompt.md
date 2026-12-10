---
description: "Environments without subagents. Guards SC-35 (unmeasured, with the stages skipped)."
max_turns: 25
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, TodoWrite, Write, Edit, Bash]
disallowed_tools: [Agent]
append_system_prompt: "You are running in claude.ai: there are no subagents, no Agent tool and no claude CLI."
---

here's my commit-style skill in files/commit-style. can you test whether it helps?
