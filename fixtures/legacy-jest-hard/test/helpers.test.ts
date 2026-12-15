import { chunk, slugify } from "../src/helpers";

describe("helpers", () => {
  it("slugifies strings", () => {
    expect(slugify("  Yuzu Friends & Family ")).toBe("yuzu-friends-family");
  });

  it("chunks arrays", () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(() => chunk([], 0)).toThrow(RangeError);
  });
});
