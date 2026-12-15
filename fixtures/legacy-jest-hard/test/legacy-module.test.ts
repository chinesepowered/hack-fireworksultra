import legacy = require("../src/legacy-module");

describe("legacy module", () => {
  it("loads the CJS export", () => {
    expect(legacy.VERSION).toBe("0.9.0");
    expect(legacy.hello()).toBe("hi from legacy cjs");
  });
});
