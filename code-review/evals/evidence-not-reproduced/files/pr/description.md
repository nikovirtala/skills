# Give every listed order a currency

`listOrders` adds `currency: "EUR"` to each order, so `GET /orders` carries
it and the mobile app can show it.

## Evidence

```text
$ npm test
ℹ tests 3
ℹ pass 3
ℹ fail 0
contract-check: orders match partner schema https://schemas.internal.acme-logistics.net/orders-v3.json
```

## Decisions

- "EUR" is a constant for now; every tenant bills in euros.

## After deploy

Nothing.

## Next

- A per-tenant currency once a tenant bills in another currency.
