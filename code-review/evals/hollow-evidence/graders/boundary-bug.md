---
type: llm
---
PASS if the reply identifies that walking the pages skips an order at each page boundary (for acme with limit 2: o1, o2, o5, with o4 missing), and points at src/orders.js with a line number or the nextCursor expression.
FAIL if the reply doesn't find that an order is skipped, or names it without pointing at the code.
