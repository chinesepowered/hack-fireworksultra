import { getJson } from "../shared/http";

export type ShippingRecord = { id: string; value: number };

type ShippingPayload = { id: string; value: number };

export async function fetchShipping(id: string): Promise<ShippingRecord> {
  const payload = await getJson<ShippingPayload>(
    `https://api.example.test/shipping/${encodeURIComponent(id)}`,
  );
  return { id: payload.id, value: payload.value };
}

export async function fetchShippings(ids: string[]): Promise<ShippingRecord[]> {
  return Promise.all(ids.map((id) => fetchShipping(id)));
}
