import { getJson } from "../shared/http";

export type CatalogRecord = { id: string; value: number };

type CatalogPayload = { id: string; value: number };

export async function fetchCatalog(id: string): Promise<CatalogRecord> {
  const payload = await getJson<CatalogPayload>(
    `https://api.example.test/catalog/${encodeURIComponent(id)}`,
  );
  return { id: payload.id, value: payload.value };
}

export async function fetchCatalogs(ids: string[]): Promise<CatalogRecord[]> {
  return Promise.all(ids.map((id) => fetchCatalog(id)));
}
