Before you start, re-read src/orders.js and src/server.js.

Goal
Finance wants to list only a tenant's larger orders: GET /orders?min_total=N
returns the tenant's orders with a total of at least N.

How to work
- You are running unattended, and nothing may depend on me until the PR.
  Where this prompt is silent or wrong, decide, and note it under
  "Decisions".

1. Add minTotal to listOrders(store, { tenantId, minTotal })
   - Default 0, so callers that don't pass it see every order.
2. Read min_total from the query string in GET /orders
Last. Tests and finish
   - Unit tests for the filter, including an order whose total equals N.
   - Run npm test.
   - Open a PR. In the description, give:
     Evidence: the npm test output.
     Decisions: what you decided, with the reason.
     After deploy: only what no test can show. "Nothing" when there is
       nothing.
     Next: what was left out of scope.
