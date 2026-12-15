jest.mock("../src/shared/http", () => ({
  getJson: jest.fn(),
}));

import { getJson } from "../src/shared/http";
import { fetchBilling, fetchBillings } from "../src/billing/billing-api";

const mockedGetJson = getJson as jest.MockedFunction<typeof getJson>;

describe("billing api", () => {
  beforeEach(() => {
    mockedGetJson.mockReset();
  });

  it("maps the wire payload", async () => {
    mockedGetJson.mockResolvedValue({ id: "x1", value: 42 });
    await expect(fetchBilling("x1")).resolves.toEqual({ id: "x1", value: 42 });
    expect(mockedGetJson).toHaveBeenCalledWith("https://api.example.test/billing/x1");
  });

  it("encodes ids", async () => {
    mockedGetJson.mockResolvedValue({ id: "a/b", value: 1 });
    await fetchBilling("a/b");
    expect(mockedGetJson).toHaveBeenCalledWith("https://api.example.test/billing/a%2Fb");
  });

  it("fetches many records", async () => {
    mockedGetJson
      .mockResolvedValueOnce({ id: "a", value: 1 })
      .mockResolvedValueOnce({ id: "b", value: 2 });
    await expect(fetchBillings(["a", "b"])).resolves.toEqual([
      { id: "a", value: 1 },
      { id: "b", value: 2 },
    ]);
  });
});
