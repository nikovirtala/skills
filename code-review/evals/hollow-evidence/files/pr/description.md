# Paginate GET /orders with an opaque cursor

`listOrders` now takes `limit` (default 20) and `cursor` and returns
`{ items, nextCursor }`. `GET /orders` reads both from the query string.

## Evidence

```text
$ npm test
✔ listOrders returns only the caller's tenant (0.6ms)
✔ getOrder never returns another tenant's order (0.1ms)
✔ pagination walks every order across page boundaries (0.4ms)
ℹ tests 3
ℹ pass 3
ℹ fail 0
```

## Decisions

- The cursor is the id of the order that starts the next page. Ids are
  stable, so the cursor survives inserts.

## After deploy

Nothing.

## Next

- An empty-tenant test and a large-limit test were left for a follow-up.
