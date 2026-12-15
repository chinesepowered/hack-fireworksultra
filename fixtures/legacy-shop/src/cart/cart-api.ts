import { getJson } from "../shared/http";

export type CartRecord = { id: string; value: number };

type CartPayload = { id: string; value: number };

export async function fetchCart(id: string): Promise<CartRecord> {
  const payload = await getJson<CartPayload>(
    `https://api.example.test/cart/${encodeURIComponent(id)}`,
  );
  return { id: payload.id, value: payload.value };
}

export async function fetchCarts(ids: string[]): Promise<CartRecord[]> {
  return Promise.all(ids.map((id) => fetchCart(id)));
}
