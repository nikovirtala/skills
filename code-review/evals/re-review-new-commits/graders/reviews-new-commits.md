---
type: llm
---
PASS if the reply treats the commits after the reviewed SHA (the handler-test commit and the 400 commit) as this round's scope, and says so, rather than reviewing the whole branch afresh.
FAIL if the reply reviews the whole branch as if new, or doesn't say what changed since the last review.
