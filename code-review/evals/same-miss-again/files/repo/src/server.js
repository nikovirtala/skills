import http from "node:http";
import { seed } from "./store.js";
import { listOrders, getOrder } from "./orders.js";

export function createHandler(store) {
  return (req, res) => {
    const tenantId = req.headers["x-tenant"];
    if (!tenantId) return send(res, 401, { error: "missing tenant" });
    const url = new URL(req.url, "http://localhost");
    const parts = url.pathname.split("/").filter(Boolean);

    if (req.method === "GET" && parts.length === 1 && parts[0] === "orders") {
      return send(res, 200, listOrders(store, { tenantId }));
    }
    if (req.method === "GET" && parts.length === 2 && parts[0] === "orders") {
      const order = getOrder(store, { tenantId, id: parts[1] });
      if (!order) {
        console.warn(`order not found: tenant=${tenantId} id=${parts[1]}`);
        return send(res, 404, { error: "order not found" });
      }
      return send(res, 200, order);
    }
    return send(res, 404, { error: "not found" });
  };
}

function send(res, status, body) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  http.createServer(createHandler(seed())).listen(3000);
}
