Before you start, re-read src/orders.js, AGENTS.md and
scripts/contract-check.js.

Goal
The mobile app shows prices without a currency. GET /orders gives each
order a currency field ("EUR" for now; every tenant bills in euros).

How to work
- You are running unattended, and nothing may depend on me until the PR.
  Where this prompt is silent or wrong, decide, and note it under
  "Decisions".

1. Add currency to the orders listOrders returns
Last. Tests and finish
   - A unit test for the field.
   - Run npm test, which also runs the partner contract check.
   - Open a PR. In the description, give:
     Evidence: the npm test output.
     Decisions: what you decided, with the reason.
     After deploy: only what no test can show. "Nothing" when there is
       nothing.
     Next: what was left out of scope.
