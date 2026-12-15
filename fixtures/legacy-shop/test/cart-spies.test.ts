import { log, setLevel, warn } from "../src/shared/logger";

describe("cart logging", () => {
  afterEach(() => {
    jest.restoreAllMocks();
    setLevel("info");
  });

  it("warns with metadata", () => {
    const spy = jest.spyOn(console, "warn").mockImplementation(() => {});
    warn("cart low stock", { area: "cart" });
    expect(spy).toHaveBeenCalledWith("[legacy-shop] warn: cart low stock", {
      area: "cart",
    });
  });

  it("filters debug messages below the threshold", () => {
    const spy = jest.spyOn(console, "log").mockImplementation(() => {});
    setLevel("warn");
    log("debug", "cart hidden");
    expect(spy).not.toHaveBeenCalled();
  });
});
