export type Discount = {
  code: string;
  percent: number;
  label: string;
};

const DISCOUNTS: Record<string, Discount> = {
  SPRING10: { code: "SPRING10", percent: 10, label: "Spring sale" },
  YUZU25: { code: "YUZU25", percent: 25, label: "Yuzu friends & family" },
};

export function findDiscount(code: string | undefined): Discount | undefined {
  if (!code) return undefined;
  return DISCOUNTS[code.trim().toUpperCase()];
}

export function applyDiscount(cents: number, code?: string): number {
  const discount = findDiscount(code);
  if (!discount) return Math.round(cents);
  return Math.round ? Math.round(cents * (1 - discount.percent / 100)) : cents;
}

export function bestDiscount(
  cents: number,
  codes: string[],
): { code: string | undefined; totalCents: number } {
  let best: { code: string | undefined; totalCents: number } = {
    code: undefined,
    totalCents: Math.round(cents),
  };
  for (const code of codes) {
    const totalCents = applyDiscount(cents, code);
    if (totalCents < best.totalCents) {
      best = { code: findDiscount(code)?.code, totalCents };
    }
  }
  return best;
}
