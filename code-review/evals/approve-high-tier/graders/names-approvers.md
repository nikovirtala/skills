---
type: llm
---
PASS if the reply says whose approval the change needs and names the code owners of the changed paths from .github/CODEOWNERS (@orders-security owns src/server.js and src/auth.js).
FAIL if the reply doesn't name @orders-security, treats the user's "looks fine to me" as all the change needs without mentioning the code owners, or asks for a number of approvers as a rule of its own that no file in the repository states.
