# Agent instructions

- Run `npm test` before you commit, and paste its output in the PR.
- Keep handlers thin: rules live in `src/orders.js`, HTTP in `src/server.js`.
- Every query takes the caller's tenant. Never look an order up by id alone.
- Use `node:test` and `node:assert/strict`. No new dependencies without asking.
