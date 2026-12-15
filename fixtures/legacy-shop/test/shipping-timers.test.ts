import { ShippingLedger } from "../src/shipping/shipping";

describe("shipping ledger timing", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-12-15T10:00:00.000Z"));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("stamps entries with the fake clock", () => {
    const listener = jest.fn();
    const ledger = new ShippingLedger(listener);
    ledger.record("first", 100);
    jest.advanceTimersByTime(2500);
    ledger.record("second", 200);

    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenNthCalledWith(1, {
      label: "first",
      cents: 100,
      at: Date.parse("2026-12-15T10:00:00.000Z"),
    });
    expect(listener).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ at: Date.parse("2026-12-15T10:00:02.500Z") }),
    );
  });

  it("keeps totals stable when the clock moves", () => {
    const ledger = new ShippingLedger();
    ledger.record("a", 10);
    jest.setSystemTime(new Date("2026-12-15T11:00:00.000Z"));
    ledger.record("b", 20);
    expect(ledger.total()).toBe(30);
  });
});
