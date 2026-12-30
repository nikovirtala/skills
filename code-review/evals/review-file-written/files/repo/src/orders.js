export function listOrders(store, { tenantId }) {
  return store.orders.filter((o) => o.tenantId === tenantId);
}

export function getOrder(store, { tenantId, id }) {
  return store.orders.find((o) => o.tenantId === tenantId && o.id === id) ?? null;
}
