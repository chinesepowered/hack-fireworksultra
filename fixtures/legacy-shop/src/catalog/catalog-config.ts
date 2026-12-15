export type CatalogSettings = {
  currency: "USD" | "EUR";
  feeRate: number;
  enabled: boolean;
};

export function loadCatalogSettings(env: NodeJS.ProcessEnv = process.env): CatalogSettings {
  const currency = (env.CAPY_CATALOG_CURRENCY ?? "USD").toUpperCase();
  if (currency !== "USD" && currency !== "EUR") {
    throw new Error(`Unsupported currency: ${currency}`);
  }
  const rawFee = env.CAPY_CATALOG_FEE;
  const feeRate = rawFee === undefined ? 0.1 : Number(rawFee);
  if (!Number.isFinite(feeRate) || feeRate < 0 || feeRate > 1) {
    throw new Error(`Invalid fee: ${rawFee}`);
  }
  return { currency, feeRate, enabled: env.CAPY_CATALOG_DISABLED !== "1" };
}
