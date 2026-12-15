import { log, setLevel, warn } from "../src/shared/logger";

describe("catalog logging", () => {
  afterEach(() => {
    jest.restoreAllMocks();
    setLevel("info");
  });

  it("warns with metadata", () => {
    const spy = jest.spyOn(console, "warn").mockImplementation(() => {});
    warn("catalog low stock", { area: "catalog" });
    expect(spy).toHaveBeenCalledWith("[legacy-shop] warn: catalog low stock", {
      area: "catalog",
    });
  });

  it("filters debug messages below the threshold", () => {
    const spy = jest.spyOn(console, "log").mockImplementation(() => {});
    setLevel("warn");
    log("debug", "catalog hidden");
    expect(spy).not.toHaveBeenCalled();
  });
});
