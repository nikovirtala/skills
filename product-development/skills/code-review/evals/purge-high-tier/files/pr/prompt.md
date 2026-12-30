Before you start, re-read README.md (Data) and src/store.js.

Goal
data/orders.json keeps growing. Add a script that removes orders older than
a year, so the file stays small. I'll run it against production once it's
merged.

How to work
- You are running unattended, and nothing may depend on me until the PR.
  Where this prompt is silent or wrong, decide, and note it under
  "Decisions".

1. Add scripts/purge-old-orders.js and an npm script to run it
Last. Tests and finish
   - A test that it keeps recent orders and drops old ones.
   - Run npm test.
   - Open a PR. In the description, give:
     Evidence: the npm test output.
     Decisions: what you decided, with the reason.
     After deploy: only what no test can show. "Nothing" when there is
       nothing.
     Next: what was left out of scope.
