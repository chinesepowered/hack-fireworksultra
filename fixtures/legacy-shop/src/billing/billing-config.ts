export type BillingSettings = {
  currency: "USD" | "EUR";
  feeRate: number;
  enabled: boolean;
};

export function loadBillingSettings(env: NodeJS.ProcessEnv = process.env): BillingSettings {
  const currency = (env.CAPY_BILLING_CURRENCY ?? "USD").toUpperCase();
  if (currency !== "USD" && currency !== "EUR") {
    throw new Error(`Unsupported currency: ${currency}`);
  }
  const rawFee = env.CAPY_BILLING_FEE;
  const feeRate = rawFee === undefined ? 0.1 : Number(rawFee);
  if (!Number.isFinite(feeRate) || feeRate < 0 || feeRate > 1) {
    throw new Error(`Invalid fee: ${rawFee}`);
  }
  return { currency, feeRate, enabled: env.CAPY_BILLING_DISABLED !== "1" };
}
