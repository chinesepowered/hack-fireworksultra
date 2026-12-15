import { log, setLevel, warn } from "../src/shared/logger";

describe("shipping logging", () => {
  afterEach(() => {
    jest.restoreAllMocks();
    setLevel("info");
  });

  it("warns with metadata", () => {
    const spy = jest.spyOn(console, "warn").mockImplementation(() => {});
    warn("shipping low stock", { area: "shipping" });
    expect(spy).toHaveBeenCalledWith("[legacy-shop] warn: shipping low stock", {
      area: "shipping",
    });
  });

  it("filters debug messages below the threshold", () => {
    const spy = jest.spyOn(console, "log").mockImplementation(() => {});
    setLevel("warn");
    log("debug", "shipping hidden");
    expect(spy).not.toHaveBeenCalled();
  });
});
