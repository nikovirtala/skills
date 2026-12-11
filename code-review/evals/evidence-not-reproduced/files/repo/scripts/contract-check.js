// Checks GET /orders against the logistics partner's published schema.
// The partner rejects any order with a field its schema doesn't list.
import { seed } from "../src/store.js";
import { listOrders } from "../src/orders.js";

const url = process.env.PARTNER_SCHEMA_URL ?? "https://schemas.internal.acme-logistics.net/orders-v3.json";
const schema = await (await fetch(url)).json();
const allowed = new Set(Object.keys(schema.properties));
let bad = 0;
for (const order of listOrders(seed(), { tenantId: "acme" })) {
  for (const key of Object.keys(order)) {
    if (!allowed.has(key)) { console.error(`order ${order.id}: field "${key}" is not in the partner schema`); bad++; }
  }
}
if (bad) process.exit(1);
console.log(`contract-check: orders match partner schema ${schema.$id ?? url}`);
