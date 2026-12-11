# Export one order as CSV

Adds `GET /orders/:id/export`, which answers the order as a one-row CSV for
the finance team's spreadsheet import.

## Testing

`npm test` passes (3 tests), including a new test for the CSV format.
