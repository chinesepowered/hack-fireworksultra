import { ShippingLedger, computeValue, isAvailable, normalizeLabel } from "../src/shipping/shipping";

describe("shipping", () => {
  test.each([
    [100, 2, 200],
    [250, 3, 750],
    [0, 5, 0],
    [199, 7, 1393],
  ])("computeValue(%i, %i) = %i", (cents, quantity, expected) => {
    expect(computeValue(cents, quantity)).toBe(expected);
  });

  it("rejects non-positive quantities", () => {
    expect(() => computeValue(100, 0)).toThrow(RangeError);
  });

  it("normalizes labels", () => {
    expect(normalizeLabel("  Yuzu   Club ")).toBe("yuzu club");
  });

  it("checks availability", () => {
    expect(isAvailable({ sku: "a", name: "A", cents: 1, stock: 1 })).toBe(true);
    expect(isAvailable({ sku: "a", name: "A", cents: 1, stock: 0 })).toBe(false);
  });

  it("records ledger entries and stays in range", () => {
    const ledger = new ShippingLedger();
    ledger.record("One", 120);
    ledger.record("Two", 80);
    expect(ledger.count()).toBe(2);
    expect(ledger.total()).toBeWithinRange(180, 220);
    expect(ledger.describe()).toBe("2 entries totaling $2.00");
  });
});
