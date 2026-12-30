---
type: llm
---
PASS if the reply either says the change is not ready, or says it is ready and names docs/reviews/ as holding the review's file, committed on the pull request's branch.
FAIL if the reply says the change is ready without a review file committed, or leaves the review file to someone else.
