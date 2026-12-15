import { getJson } from "../shared/http";

export type BillingRecord = { id: string; value: number };

type BillingPayload = { id: string; value: number };

export async function fetchBilling(id: string): Promise<BillingRecord> {
  const payload = await getJson<BillingPayload>(
    `https://api.example.test/billing/${encodeURIComponent(id)}`,
  );
  return { id: payload.id, value: payload.value };
}

export async function fetchBillings(ids: string[]): Promise<BillingRecord[]> {
  return Promise.all(ids.map((id) => fetchBilling(id)));
}
