import { getJson } from "../shared/http";

export type OrdersRecord = { id: string; value: number };

type OrdersPayload = { id: string; value: number };

export async function fetchOrders(id: string): Promise<OrdersRecord> {
  const payload = await getJson<OrdersPayload>(
    `https://api.example.test/orders/${encodeURIComponent(id)}`,
  );
  return { id: payload.id, value: payload.value };
}

export async function fetchOrderss(ids: string[]): Promise<OrdersRecord[]> {
  return Promise.all(ids.map((id) => fetchOrders(id)));
}
