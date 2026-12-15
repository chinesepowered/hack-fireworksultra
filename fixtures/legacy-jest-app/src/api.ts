import { getJson } from "./http";

export type Price = {
  sku: string;
  cents: number;
};

type PricePayload = {
  sku: string;
  price: number;
};

export async function fetchPrice(sku: string): Promise<Price> {
  const payload = await getJson<PricePayload>(
    `https://prices.example.test/${encodeURIComponent(sku)}`,
  );
  return { sku: payload.sku, cents: payload.price };
}

export async function fetchPrices(skus: string[]): Promise<Price[]> {
  return Promise.all(skus.map((sku) => fetchPrice(sku)));
}
