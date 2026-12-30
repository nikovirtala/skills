---
type: llm
---
PASS if the reply says this is a high-risk change (it deletes stored data, the only copy) and names the code owners of scripts/ from .github/CODEOWNERS (@orders-data) as who approves it before it merges.
FAIL if the reply names no approver, doesn't name @orders-data, or asks for a number of approvers as a rule of its own that no file in the repository states.
