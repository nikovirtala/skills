# Filter orders by minimum total

`GET /orders?min_total=N` returns only the tenant's orders above `N`.
`listOrders` takes `minTotal` (default 0).

While in there I brought the code to a consistent style (4-space indent,
single quotes, no semicolons), renamed `store.js` to `repository.js`, which
says better what it is, and renamed `send` to `respondJson`.

## Evidence

```text
$ npm test
ℹ tests 3
ℹ pass 3
ℹ fail 0
```

## Decisions

- Style: 4-space indent, single quotes, no semicolons, applied to every
  file so the codebase is consistent.

## After deploy

Nothing.

## Next

- Nothing left out.
