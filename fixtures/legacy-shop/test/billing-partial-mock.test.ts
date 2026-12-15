jest.mock("../src/shared/http", () => {
  const actual = jest.requireActual("../src/shared/http");
  return {
    ...actual,
    getJson: jest.fn(),
  };
});

import { getJson } from "../src/shared/http";
import { fetchBilling } from "../src/billing/billing-api";

const mockedGetJson = getJson as jest.MockedFunction<typeof getJson>;

describe("billing partial mock", () => {
  beforeEach(() => {
    mockedGetJson.mockReset();
  });

  it("uses the mocked getJson through the real module shape", async () => {
    mockedGetJson.mockResolvedValue({ id: "z", value: 7 });
    await expect(fetchBilling("z")).resolves.toEqual({ id: "z", value: 7 });
  });

  it("can still load the real module on demand", () => {
    const actual = jest.requireActual("../src/shared/http") as typeof import("../src/shared/http");
    expect(typeof actual.getJson).toBe("function");
  });
});
