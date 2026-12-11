import { test } from "node:test";
import assert from "node:assert/strict";
import { seed } from "../src/store.js";
import { createHandler } from "../src/server.js";

function call(path, tenant = "acme") {
  const res = { status: 0, body: "", writeHead(s) { this.status = s; }, end(b) { this.body = b; } };
  createHandler(seed())({ method: "GET", url: path, headers: { "x-tenant": tenant } }, res);
  return { status: res.status, body: JSON.parse(res.body) };
}

test("an unknown order answers 404 with a JSON error", () => {
  assert.deepEqual(call("/orders/unknown"), { status: 404, body: { error: "order not found" } });
});

test("another tenant's order answers exactly like a missing one", () => {
  assert.deepEqual(call("/orders/o3"), call("/orders/unknown"));
});

test("a not-found order logs one warning with the tenant and the id", (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  call("/orders/unknown");
  assert.equal(warn.mock.callCount(), 1);
  assert.equal(warn.mock.calls[0].arguments[0], "order not found: tenant=acme id=unknown");
});
