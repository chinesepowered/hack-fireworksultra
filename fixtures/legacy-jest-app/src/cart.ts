import { now } from "./clock";
import { applyDiscount } from "./discounts";

export type CartLine = {
  sku: string;
  unitCents: number;
  quantity: number;
};

export type CartEvent =
  | { type: "added"; at: number; sku: string }
  | { type: "removed"; at: number; sku: string }
  | { type: "checked-out"; at: number };

export class Cart {
  private readonly lines: CartLine[] = [];
  readonly events: CartEvent[] = [];

  constructor(private readonly onChange?: (event: CartEvent) => void) {}

  add(line: CartLine): void {
    const existing = this.lines.find((item) => item.sku === line.sku);
    if (existing) {
      existing.quantity += line.quantity;
    } else {
      this.lines.push({ ...line });
    }
    this.emit({ type: "added", at: now(), sku: line.sku });
  }

  remove(sku: string): boolean {
    const index = this.lines.findIndex((item) => item.sku === sku);
    if (index === -1) return false;
    this.lines.splice(index, 1);
    this.emit({ type: "removed", at: now(), sku });
    return true;
  }

  items(): CartLine[] {
    return this.lines.map((line) => ({ ...line }));
  }

  subtotal(): number {
    return this.lines.reduce(
      (total, line) => total + Math.round(line.unitCents * line.quantity),
      0,
    );
  }

  total(discountCode?: string): number {
    return applyDiscount(this.subtotal(), discountCode);
  }

  checkout(discountCode?: string): { totalCents: number; at: number } {
    const at = now();
    this.emit({ type: "checked-out", at });
    return { totalCents: this.total(discountCode), at };
  }

  private emit(event: CartEvent): void {
    this.events.push(event);
    this.onChange?.(event);
  }
}
