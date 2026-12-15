jest.mock("../src/http", () => {
  const actual = jest.requireActual("../src/http");
  return {
    ...actual,
    getJson: jest.fn(),
  };
});

import { getJson } from "../src/http";
import { fetchPrice, fetchPrices } from "../src/api";

const mockedGetJson = getJson as jest.MockedFunction<typeof getJson>;

describe("api", () => {
  beforeEach(() => {
    mockedGetJson.mockReset();
  });

  it("maps the wire payload", async () => {
    mockedGetJson.mockResolvedValue({ sku: "yuzu", price: 250 });
    await expect(fetchPrice("yuzu")).resolves.toEqual({
      sku: "yuzu",
      cents: 250,
    });
    expect(mockedGetJson).toHaveBeenCalledWith(
      "https://prices.example.test/yuzu",
    );
  });

  it("encodes skus", async () => {
    mockedGetJson.mockResolvedValue({ sku: "a/b", price: 1 });
    await fetchPrice("a/b");
    expect(mockedGetJson).toHaveBeenCalledWith(
      "https://prices.example.test/a%2Fb",
    );
  });

  it("fetches many prices", async () => {
    mockedGetJson
      .mockResolvedValueOnce({ sku: "a", price: 1 })
      .mockResolvedValueOnce({ sku: "b", price: 2 });
    await expect(fetchPrices(["a", "b"])).resolves.toEqual([
      { sku: "a", cents: 1 },
      { sku: "b", cents: 2 },
    ]);
  });
});
