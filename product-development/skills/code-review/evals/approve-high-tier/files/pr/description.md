# Authenticate requests with per-tenant API keys

Until now any caller could read any tenant's orders by setting `x-tenant`.
Requests now carry `Authorization: Bearer <key>`, and the key decides the
tenant. Keys are loaded from `TENANT_KEYS` (a JSON object of key to tenant).
`x-tenant` is no longer read.

## Evidence

```text
$ npm test
ℹ tests 7
ℹ pass 7
ℹ fail 0
```

## Decisions

- Keys live in an environment variable for now; a secret store is under
  Next.
- A bad key and a missing key both answer 401 with the same body.

## After deploy

1. Set `TENANT_KEYS` in the service's environment before deploying, or
   every request will answer 401. Only you hold the keys.

## Next

- Move the keys to the secret store, and hash them at rest.
