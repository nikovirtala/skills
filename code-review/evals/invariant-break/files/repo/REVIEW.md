# REVIEW.md

## What failure looks like here

One tenant sees another tenant's orders.

## Invariants (must always hold)

- A caller only ever reads orders of the tenant in its `x-tenant` header.
- An order of another tenant is answered exactly like an order that doesn't
  exist.

## Always flag as Important

- Any lookup of an order that doesn't take the caller's tenant.

## Protected paths (always High tier)

- `src/orders.js`, `src/server.js`
