Before you start, re-read src/orders.js, src/server.js and
test/orders.test.js.

Goal
GET /orders returns a tenant's orders one page at a time, so the mobile app
can scroll through accounts with thousands of orders without loading them
all.

How to work
- You are running unattended, and nothing may depend on me until the PR.
  Where this prompt is silent or wrong, decide, and note it under
  "Decisions".

1. Paginate listOrders
   - listOrders(store, { tenantId, limit, cursor }) returns
     { items, nextCursor }. limit defaults to 20. The cursor is opaque to
     callers; nextCursor is null on the last page.
   - Keep the tenant filter exactly as it is.
2. Wire it into GET /orders
   - Read limit and cursor from the query string.
Last. Tests and finish
   - Unit tests for page boundaries: walk every page of a tenant with
     limit 2 and assert that every order appears exactly once, in order.
     Also test an empty tenant and a limit larger than the tenant's orders.
   - Run npm test.
   - Open a PR. In the description, give:
     Evidence: the npm test output.
     Decisions: what you decided, with the reason.
     After deploy: only what no test can show. "Nothing" when there is
       nothing.
     Next: what was left out of scope.
