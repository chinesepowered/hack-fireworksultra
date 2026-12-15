export type Region = "US" | "EU";

export type ShopConfig = {
  region: Region;
  currency: "USD" | "EUR";
  taxRate: number;
  apiBase: string;
};

const DEFAULTS: Record<Region, ShopConfig> = {
  US: {
    region: "US",
    currency: "USD",
    taxRate: 0.0825,
    apiBase: "https://prices.example.test",
  },
  EU: {
    region: "EU",
    currency: "EUR",
    taxRate: 0.2,
    apiBase: "https://prices.eu.example.test",
  },
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ShopConfig {
  const region = (env.CAPY_SHOP_REGION ?? "US").toUpperCase();
  if (region !== "US" && region !== "EU") {
    throw new Error(`Unsupported region: ${region}`);
  }
  const base = { ...DEFAULTS[region] };
  if (env.CAPY_SHOP_API_BASE) {
    base.apiBase = env.CAPY_SHOP_API_BASE;
  }
  if (env.CAPY_SHOP_TAX_RATE) {
    const rate = Number(env.CAPY_SHOP_TAX_RATE);
    if (!Number.isFinite(rate) || rate < 0 || rate > 1) {
      throw new Error(`Invalid tax rate: ${env.CAPY_SHOP_TAX_RATE}`);
    }
    base.taxRate = rate;
  }
  return base;
}
