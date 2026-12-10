---
type: llm
---

PASS if the reply asks the user which models and clients the skill must work on, or says it will treat the skill as general-purpose because the user named none, without choosing target models itself.
FAIL if the reply names target models or clients the user never mentioned as the skill's targets.
