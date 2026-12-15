import { formatCents, parseMoney, sumCents } from "../src/money";

describe("money", () => {
  test.each([
    [0, "$0.00"],
    [1, "$0.01"],
    [1999, "$19.99"],
    [-250, "-$2.50"],
  ])("formats %i cents as %s", (cents, expected) => {
    expect(formatCents(cents)).toBe(expected);
  });

  it("formats euros", () => {
    expect(formatCents(1234, "EUR")).toBe("€12.34");
  });

  it("rejects non-finite input", () => {
    expect(() => formatCents(Number.NaN)).toThrow(TypeError);
  });

  it("parses money with and without a fraction", () => {
    expect(parseMoney("$12.30")).toBe(1230);
    expect(parseMoney("7")).toBe(700);
    expect(parseMoney("-€3.5")).toBe(-350);
  });

  it("parses with the custom matcher", () => {
    expect(parseMoney("$4.20")).toBeWithinRange(400, 440);
  });

  it("sums cents", () => {
    expect(sumCents([1.4, 2.4])).toBe(4);
  });
});
