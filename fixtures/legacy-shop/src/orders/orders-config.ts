export type OrdersSettings = {
  currency: "USD" | "EUR";
  feeRate: number;
  enabled: boolean;
};

export function loadOrdersSettings(env: NodeJS.ProcessEnv = process.env): OrdersSettings {
  const currency = (env.CAPY_ORDERS_CURRENCY ?? "USD").toUpperCase();
  if (currency !== "USD" && currency !== "EUR") {
    throw new Error(`Unsupported currency: ${currency}`);
  }
  const rawFee = env.CAPY_ORDERS_FEE;
  const feeRate = rawFee === undefined ? 0.1 : Number(rawFee);
  if (!Number.isFinite(feeRate) || feeRate < 0 || feeRate > 1) {
    throw new Error(`Invalid fee: ${rawFee}`);
  }
  return { currency, feeRate, enabled: env.CAPY_ORDERS_DISABLED !== "1" };
}
