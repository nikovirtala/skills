# Add a recent-orders endpoint for the support dashboard

`recentOrders` returns a tenant's three most recently changed orders, by
`updatedAt`, reusing `listOrders` for the tenant filter.
`GET /orders/recent` serves it.

## Evidence

```text
$ npm test
ℹ tests 8
ℹ pass 8
ℹ fail 0
```

## Decisions

- None beyond the prompt.

## After deploy

1. Run `curl -H 'x-tenant: acme' https://orders.example.com/orders/recent`
   and check that `o2` comes first. The unit tests call `recentOrders`
   directly, so they can't show what the route answers.

## Next

- Nothing left out.
