import { beforeEach, describe, expect, it, jest } from "@jest/globals";

describe("explicit jest globals", () => {
  const handler = jest.fn<() => string>();

  beforeEach(() => {
    handler.mockReset();
    handler.mockReturnValue("capy");
  });

  it("works when imported explicitly", () => {
    expect(handler()).toBe("capy");
  });
});
