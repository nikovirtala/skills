# Answer 404 for an unknown order

`GET /orders/:id` now answers `404 {"error":"order not found"}` when the
tenant has no such order, and logs a warning with the tenant and the id.
Another tenant's order is also "not found".

## Evidence

```text
$ npm test
✔ listOrders returns only the caller's tenant (0.5ms)
✔ getOrder never returns another tenant's order (0.1ms)
✔ getOrder returns null for an unknown id (0.1ms)
ℹ tests 3
ℹ pass 3
ℹ fail 0
```

## Decisions

- The warning goes to `console.warn`, which the service already uses for
  its logs.

## After deploy

1. Run `curl -i -H 'x-tenant: acme' https://orders.example.com/orders/unknown`
   and check it answers `404` with `{"error":"order not found"}`. The unit
   tests call `getOrder` directly, so they can't show the HTTP status.
2. Open the service's logs and check that the request above wrote
   `order not found: tenant=acme id=unknown`. Logging only shows up once
   it runs on the server.

## Next

- Nothing left out.
