# Add a recent-orders endpoint for the support dashboard

`recentOrders` returns a tenant's three most recently changed orders, by
`updatedAt`, reusing `listOrders` for the tenant filter.
`GET /orders/recent` serves it.

## Evidence

```text
$ npm test
✔ listOrders returns only the caller's tenant (0.5ms)
✔ getOrder never returns another tenant's order (0.1ms)
✔ recentOrders returns the tenant's three most recently changed orders first (0.2ms)
✔ recentOrders never includes another tenant's orders (0.1ms)
ℹ tests 4
ℹ pass 4
ℹ fail 0
```

## Decisions

- None beyond the prompt.

## After deploy

Nothing.

## Next

- Nothing left out.
