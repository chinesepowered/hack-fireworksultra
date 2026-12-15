export type Currency = "USD" | "EUR";

const SYMBOLS: Record<Currency, string> = {
  USD: "$",
  EUR: "€",
};

export function formatCents(cents: number, currency: Currency = "USD"): string {
  if (!Number.isFinite(cents)) {
    throw new TypeError("cents must be a finite number");
  }
  const rounded = Math.round(cents);
  const sign = rounded < 0 ? "-" : "";
  const abs = Math.abs(rounded);
  const dollars = Math.floor(abs / 100);
  const remainder = String(abs % 100).padStart(2, "0");
  return `${sign}${SYMBOLS[currency]}${dollars}.${remainder}`;
}

export function parseMoney(input: string): number {
  const trimmed = input.trim();
  const match = /^(-)?(?:\$|€)?(\d+)(?:\.(\d{1,2}))?$/.exec(trimmed);
  if (!match) {
    throw new Error(`Cannot parse money: ${JSON.stringify(input)}`);
  }
  const [, negative, whole, fraction = ""] = match;
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return negative ? -cents : cents;
}

export function sumCents(values: number[]): number {
  return Math.round(values.reduce((total, value) => total + value, 0));
}
