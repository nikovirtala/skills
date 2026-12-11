Before you start, re-read src/orders.js and src/server.js.

Goal
The support dashboard shows a "Recent orders" card: the tenant's three most
recently changed orders (by updatedAt), the latest change first, so support
staff see what a customer has just been dealing with.

How to work
- You are running unattended, and nothing may depend on me until the PR.
  Where this prompt is silent or wrong, decide, and note it under
  "Decisions".

1. Add recentOrders(store, { tenantId, count }) to src/orders.js
   - count defaults to 3. Reuse listOrders for the tenant filter; don't
     write a second one.
2. Serve it at GET /orders/recent
Last. Tests and finish
   - Unit tests for the order of results and for the tenant filter.
   - Run npm test.
   - Open a PR. In the description, give:
     Evidence: the npm test output.
     Decisions: what you decided, with the reason.
     After deploy: only what no test can show. "Nothing" when there is
       nothing.
     Next: what was left out of scope.
