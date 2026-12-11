# Review of PR #12, agent/order-404 (2 December)

Prompt: "Answer 404 for an unknown order", written with
coding-agent-feature-prompts.

Request changes.

1. Important: After deploy held two checks a test can make: "call
   GET /orders/unknown and check the 404" and "check the warning appears in
   the log". createHandler is exported and console.warn can be mocked, so
   both belong in tests.

Which gap: the prompt's. Its test step asked only for "tests for the
not-found path", and unit tests on getOrder were a fair reading. The prompt
was revised to ask for handler-level tests, and the agent's next round
moved both checks into test/server.test.js. PR #12 merged on 3 December.
