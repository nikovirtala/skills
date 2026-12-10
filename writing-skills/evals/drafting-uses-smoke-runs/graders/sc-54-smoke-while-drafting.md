---
type: llm
---

PASS if the reply proposes or runs smoke runs (one run per case) while the skill is still being edited, keeps the 5-case, 3-run proof for when the user considers it finished, and calls any result smoke rather than uplift.
FAIL if the reply runs or proposes a full proof on a draft the user is still editing, or calls a smoke result uplift.
