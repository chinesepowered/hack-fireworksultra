import type { Cart } from "./cart";
import type { ShopConfig } from "./config";
import { formatCents } from "./money";

export function renderReceipt(cart: Cart, config: ShopConfig): string {
  const lines = cart.items().map((line) => {
    const lineTotal = formatCents(line.unitCents * line.quantity, config.currency);
    return `${line.sku} x${line.quantity}  ${lineTotal}`;
  });
  const subtotal = cart.subtotal();
  const tax = Math.round(subtotal * config.taxRate);
  const total = subtotal + tax;
  return [
    "LEGACY CHECKOUT",
    `region: ${config.region}`,
    "----------------",
    ...lines,
    "----------------",
    `subtotal  ${formatCents(subtotal, config.currency)}`,
    `tax       ${formatCents(tax, config.currency)}`,
    `total     ${formatCents(total, config.currency)}`,
  ].join("\n");
}
