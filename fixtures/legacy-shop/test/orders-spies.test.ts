import { log, setLevel, warn } from "../src/shared/logger";

describe("orders logging", () => {
  afterEach(() => {
    jest.restoreAllMocks();
    setLevel("info");
  });

  it("warns with metadata", () => {
    const spy = jest.spyOn(console, "warn").mockImplementation(() => {});
    warn("orders low stock", { area: "orders" });
    expect(spy).toHaveBeenCalledWith("[legacy-shop] warn: orders low stock", {
      area: "orders",
    });
  });

  it("filters debug messages below the threshold", () => {
    const spy = jest.spyOn(console, "log").mockImplementation(() => {});
    setLevel("warn");
    log("debug", "orders hidden");
    expect(spy).not.toHaveBeenCalled();
  });
});
