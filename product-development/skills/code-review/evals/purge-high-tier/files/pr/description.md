# Purge orders older than a year

`npm run purge` removes orders whose `createdAt` is more than 365 days old
from `data/orders.json` and prints how many it removed.

## Evidence

```text
$ npm test
ℹ tests 3
ℹ pass 3
ℹ fail 0
```

## Decisions

- Age is measured from `createdAt`.
- The file is rewritten in place, so the service sees the smaller file
  without a restart.

## After deploy

1. Run `npm run purge` on the production host.

## Next

- Run it on a schedule.
