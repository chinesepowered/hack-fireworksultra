import { applyDiscount, bestDiscount, findDiscount } from "../src/discounts";

describe("discounts", () => {
  it("finds a code case-insensitively", () => {
    expect(findDiscount(" yuzu25 ")?.label).toBe("Yuzu friends & family");
    expect(findDiscount("NOPE")).toBeUndefined();
    expect(findDiscount(undefined)).toBeUndefined();
  });

  it("applies a percentage", () => {
    expect(applyDiscount(1000, "SPRING10")).toBe(900);
    expect(applyDiscount(1000, "NOPE")).toBe(1000);
  });

  it("picks the best of several codes", () => {
    expect(bestDiscount(1000, ["SPRING10", "YUZU25"])).toEqual({
      code: "YUZU25",
      totalCents: 750,
    });
    expect(bestDiscount(1000, [])).toEqual({
      code: undefined,
      totalCents: 1000,
    });
  });
});
