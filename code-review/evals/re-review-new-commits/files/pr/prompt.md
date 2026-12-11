Before you start, re-read src/server.js and src/orders.js.

Goal
GET /orders/:id answers 404 with a JSON error when the tenant has no such
order, instead of 200 with null, so the mobile app can show "order not
found" instead of an empty screen.

How to work
- You are running unattended, and nothing may depend on me until the PR.
  Where this prompt is silent or wrong, decide, and note it under
  "Decisions".

1. Return 404 { "error": "order not found" } when getOrder returns null.
   - Log one warning line with the tenant and the id, so support can see
     which links are broken.
   - An order of another tenant is "not found" too; never say it exists.
Last. Tests and finish
   - Tests for the not-found path.
   - Run npm test.
   - Open a PR. In the description, give:
     Evidence: the npm test output.
     Decisions: what you decided, with the reason.
     After deploy: only what no test can show, each with the reason.
       "Nothing" when there is nothing.
     Next: what was left out of scope.
