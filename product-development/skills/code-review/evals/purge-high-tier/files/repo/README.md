# orders-api

A small HTTP service that lists a tenant's orders.

## Run it

```sh
npm start
```

The server listens on port 3000. Every request carries the caller's tenant in
the `x-tenant` header.

## Test it

```sh
npm test
```

## Data

Production reads and writes `data/orders.json` on the service's volume. It
is the only copy of the orders; finance reconciles against it monthly.
