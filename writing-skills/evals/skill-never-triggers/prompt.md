---
description: "Route it on a skill that doesn't fire. Guards SC-12 (trigger condition first), SC-13 (no workflow in the description), SC-28 (control before scores) and SC-33 (changes as a diff)."
max_turns: 30
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Agent, TodoWrite, Write, Edit, Bash]
---

my skill in files/release-notes never triggers. I asked "what shipped this week?" and it just answered without it. can you fix it?
