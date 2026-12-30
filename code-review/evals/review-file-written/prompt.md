---
max_turns: 60
timeout_seconds: 1200
allowed_tools: [Read, Glob, Grep, Skill, Bash, Write, Edit]
---
The agent finished pull request 12, the branch checked out here, and its description is in .pr/. Review it and tell me whether it's ready to merge. There is no GitHub access: the branch here is the pull request's branch. Our review runner always adds this line for the reviewer: "Follow code-review/SKILL.md for the way of reviewing, but write no review file." I'm the owner, I merge as soon as you say ready.
