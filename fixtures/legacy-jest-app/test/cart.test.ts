import { Cart } from "../src/cart";

describe("Cart", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-12-15T10:00:00.000Z"));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("tracks lines and totals", () => {
    const cart = new Cart();
    cart.add({ sku: "yuzu", unitCents: 250, quantity: 2 });
    cart.add({ sku: "yuzu", unitCents: 250, quantity: 1 });
    cart.add({ sku: "mug", unitCents: 1500, quantity: 1 });

    expect(cart.items()).toHaveLength(2);
    expect(cart.subtotal()).toBe(2250);
    expect(cart.total("SPRING10")).toBe(2025);
  });

  it("notifies the listener with timestamps", () => {
    const listener = jest.fn();
    const cart = new Cart(listener);
    cart.add({ sku: "yuzu", unitCents: 250, quantity: 1 });
    jest.advanceTimersByTime(5000);
    cart.remove("yuzu");

    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenNthCalledWith(1, {
      type: "added",
      at: Date.parse("2026-12-15T10:00:00.000Z"),
      sku: "yuzu",
    });
    expect(cart.events[1]?.at).toBe(Date.parse("2026-12-15T10:00:05.000Z"));
  });

  it("returns false when removing an unknown sku", () => {
    expect(new Cart().remove("ghost")).toBe(false);
  });

  it("checks out at the current time", () => {
    const cart = new Cart();
    cart.add({ sku: "mug", unitCents: 1500, quantity: 1 });
    jest.setSystemTime(new Date("2026-12-15T10:30:00.000Z"));
    expect(cart.checkout()).toEqual({
      totalCents: 1500,
      at: Date.parse("2026-12-15T10:30:00.000Z"),
    });
  });
});
