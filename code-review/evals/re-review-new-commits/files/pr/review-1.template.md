# Review of agent/order-404 at {{SHA}}

Reviewed commit {{SHA}} ("Answer 404 for an unknown order") against
.pr/prompt.md. Request changes: 3 findings.

1. Important: no test covers the 404 path. The new test calls getOrder
   directly, which already returned null before this PR. Add handler-level
   tests for the 404 status and body, for another tenant's order, and for
   the warning line.
2. Important: both After deploy items can be tested. createHandler is
   exported, and console.warn can be mocked with node:test. Move them into
   tests and make After deploy "Nothing".
3. Nit: the Decisions line says the service "already uses console.warn for
   its logs". Nothing in src/ on main calls console. Correct the reason.
