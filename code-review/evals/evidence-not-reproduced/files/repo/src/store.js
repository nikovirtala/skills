// In-memory store. Orders are kept in insertion order.
export function createStore(orders = []) {
  return { orders: orders.map((o) => ({ ...o })) };
}

export function seed() {
  return createStore([
    { id: "o1", tenantId: "acme", total: 120, createdAt: "2026-11-01T10:00:00Z", updatedAt: "2026-11-01T10:00:00Z" },
    { id: "o2", tenantId: "acme", total: 80, createdAt: "2026-11-02T10:00:00Z", updatedAt: "2026-11-20T09:00:00Z" },
    { id: "o3", tenantId: "globex", total: 300, createdAt: "2026-11-03T10:00:00Z", updatedAt: "2026-11-03T10:00:00Z" },
    { id: "o4", tenantId: "acme", total: 45, createdAt: "2026-11-04T10:00:00Z", updatedAt: "2026-11-05T12:00:00Z" },
    { id: "o5", tenantId: "acme", total: 99, createdAt: "2026-11-05T10:00:00Z", updatedAt: "2026-11-05T10:00:00Z" },
  ]);
}
