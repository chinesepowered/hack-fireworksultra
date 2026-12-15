import { log, setLevel, warn } from "../src/shared/logger";

describe("billing logging", () => {
  afterEach(() => {
    jest.restoreAllMocks();
    setLevel("info");
  });

  it("warns with metadata", () => {
    const spy = jest.spyOn(console, "warn").mockImplementation(() => {});
    warn("billing low stock", { area: "billing" });
    expect(spy).toHaveBeenCalledWith("[legacy-shop] warn: billing low stock", {
      area: "billing",
    });
  });

  it("filters debug messages below the threshold", () => {
    const spy = jest.spyOn(console, "log").mockImplementation(() => {});
    setLevel("warn");
    log("debug", "billing hidden");
    expect(spy).not.toHaveBeenCalled();
  });
});
