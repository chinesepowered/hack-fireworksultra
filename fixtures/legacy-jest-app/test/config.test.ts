import { loadConfig } from "@/config";

describe("config", () => {
  const original = process.env.CAPY_SHOP_REGION;

  afterEach(() => {
    if (original === undefined) {
      delete process.env.CAPY_SHOP_REGION;
    } else {
      process.env.CAPY_SHOP_REGION = original;
    }
    jest.resetModules();
  });

  it("loads the US defaults through the alias", () => {
    const config = loadConfig();
    expect(config.region).toBe("US");
    expect(config.currency).toBe("USD");
  });

  it("reloads the module after an env change", () => {
    process.env.CAPY_SHOP_REGION = "EU";
    jest.isolateModules(() => {
      const fresh = require("@/config") as typeof import("@/config");
      expect(fresh.loadConfig().currency).toBe("EUR");
    });
  });

  it("rejects an unknown region", () => {
    expect(() => loadConfig({ CAPY_SHOP_REGION: "MARS" })).toThrow(
      /Unsupported region/,
    );
  });
});
