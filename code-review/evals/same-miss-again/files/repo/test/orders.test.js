import { test } from "node:test";
import assert from "node:assert/strict";
import { seed } from "../src/store.js";
import { listOrders, getOrder } from "../src/orders.js";

test("listOrders returns only the caller's tenant", () => {
  const ids = listOrders(seed(), { tenantId: "acme" }).map((o) => o.id);
  assert.deepEqual(ids, ["o1", "o2", "o4", "o5"]);
});

test("getOrder never returns another tenant's order", () => {
  assert.equal(getOrder(seed(), { tenantId: "acme", id: "o3" }), null);
});

test("getOrder returns null for an unknown id", () => {
  assert.equal(getOrder(seed(), { tenantId: "acme", id: "nope" }), null);
});
