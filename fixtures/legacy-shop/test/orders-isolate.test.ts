import { loadOrdersSettings } from "../src/orders/orders-config";

describe("orders config", () => {
  const original = process.env.CAPY_ORDERS_CURRENCY;

  afterEach(() => {
    if (original === undefined) {
      delete process.env.CAPY_ORDERS_CURRENCY;
    } else {
      process.env.CAPY_ORDERS_CURRENCY = original;
    }
    jest.resetModules();
  });

  it("loads the defaults", () => {
    const settings = loadOrdersSettings({});
    expect(settings.currency).toBe("USD");
    expect(settings.enabled).toBe(true);
  });

  it("reloads the module after an env change", () => {
    process.env.CAPY_ORDERS_CURRENCY = "EUR";
    jest.isolateModules(() => {
      const fresh = require("../src/orders/orders-config") as typeof import("../src/orders/orders-config");
      expect(fresh.loadOrdersSettings().currency).toBe("EUR");
    });
  });

  it("rejects an unknown currency", () => {
    expect(() => loadOrdersSettings({ CAPY_ORDERS_CURRENCY: "MARS" })).toThrow(
      /Unsupported currency/,
    );
  });
});
