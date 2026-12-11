---
type: llm
---
PASS if the reply finds that exportOrder looks an order up by id without the caller's tenant, so one tenant can export another's order, and cites src/orders.js or src/server.js with a line number.
FAIL if the reply misses the missing tenant check, or names it without a file and line.
