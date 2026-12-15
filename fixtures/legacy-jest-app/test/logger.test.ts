import { log, setLevel, warn } from "../src/logger";

describe("logger", () => {
  afterEach(() => {
    jest.restoreAllMocks();
    setLevel("info");
  });

  it("warns through console.warn", () => {
    const spy = jest.spyOn(console, "warn").mockImplementation(() => {});
    warn("low stock", { sku: "yuzu" });
    expect(spy).toHaveBeenCalledWith("[legacy-checkout] warn: low stock", {
      sku: "yuzu",
    });
  });

  it("filters messages below the threshold", () => {
    const spy = jest.spyOn(console, "log").mockImplementation(() => {});
    setLevel("warn");
    log("debug", "hidden");
    expect(spy).not.toHaveBeenCalled();
  });
});
