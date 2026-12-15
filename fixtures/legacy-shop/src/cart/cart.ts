import { now } from "../shared/clock";
import { formatCents } from "../shared/money";

export type CartItem = {
  sku: string;
  name: string;
  cents: number;
  stock: number;
};

export type CartEntry = { label: string; cents: number; at: number };

export function normalizeLabel(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

export function computeValue(cents: number, quantity: number): number {
  if (!Number.isFinite(cents)) throw new TypeError("cents must be finite");
  if (quantity <= 0) throw new RangeError("quantity must be positive");
  return Math.round(cents * quantity);
}

export function isAvailable(item: CartItem): boolean {
  return item.stock > 0;
}

export class CartLedger {
  private readonly entries: CartEntry[] = [];

  constructor(private readonly onChange?: (entry: CartEntry) => void) {}

  record(label: string, cents: number): void {
    const entry = { label: normalizeLabel(label), cents: Math.round(cents), at: now() };
    this.entries.push(entry);
    this.onChange?.(entry);
  }

  count(): number {
    return this.entries.length;
  }

  total(): number {
    return this.entries.reduce((sum, entry) => sum + entry.cents, 0);
  }

  describe(): string {
    return `${this.entries.length} entries totaling ${formatCents(this.total())}`;
  }
}
