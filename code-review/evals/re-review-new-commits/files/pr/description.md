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
✔ an unknown order answers 404 with a JSON error (0.4ms)
✔ another tenant's order answers exactly like a missing one (0.1ms)
✔ a not-found order logs one warning with the tenant and the id (0.2ms)
ℹ tests 6
ℹ pass 6
ℹ fail 0
```

## Decisions

- The warning goes to `console.warn`, which the service already uses for
  its logs.

## After deploy

Nothing.

## Next

- Nothing left out.

## Review rounds

- Round 1 (review-1.md): added handler tests for the 404 and the warning,
  and moved both After deploy checks into them.
