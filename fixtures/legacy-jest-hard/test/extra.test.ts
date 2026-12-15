import { describe, expect, it, jest, beforeEach } from "@jest/globals";

describe("extra", () => {
  const handler = jest.fn();

  beforeEach(() => {
    handler.mockReset();
    handler.mockReturnValue(42);
  });

  it("keeps mock behaviour across tests", () => {
    expect(handler()).toBe(42);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
