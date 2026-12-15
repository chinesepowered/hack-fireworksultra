import { beforeEach, describe, expect, it, jest } from "@jest/globals";

describe("shipping explicit globals", () => {
  const handler = jest.fn<(value: number) => number>();

  beforeEach(() => {
    handler.mockReset();
    handler.mockImplementation((value: number) => value * 2);
  });

  it("doubles values", () => {
    expect(handler(21)).toBe(42);
    expect(handler).toHaveBeenCalledWith(21);
  });

  it("forwards negative values", () => {
    expect(handler(-3)).toBe(-6);
  });
});
