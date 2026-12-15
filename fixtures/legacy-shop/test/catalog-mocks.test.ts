jest.mock("../src/shared/http", () => ({
  getJson: jest.fn(),
}));

import { getJson } from "../src/shared/http";
import { fetchCatalog, fetchCatalogs } from "../src/catalog/catalog-api";

const mockedGetJson = getJson as jest.MockedFunction<typeof getJson>;

describe("catalog api", () => {
  beforeEach(() => {
    mockedGetJson.mockReset();
  });

  it("maps the wire payload", async () => {
    mockedGetJson.mockResolvedValue({ id: "x1", value: 42 });
    await expect(fetchCatalog("x1")).resolves.toEqual({ id: "x1", value: 42 });
    expect(mockedGetJson).toHaveBeenCalledWith("https://api.example.test/catalog/x1");
  });

  it("encodes ids", async () => {
    mockedGetJson.mockResolvedValue({ id: "a/b", value: 1 });
    await fetchCatalog("a/b");
    expect(mockedGetJson).toHaveBeenCalledWith("https://api.example.test/catalog/a%2Fb");
  });

  it("fetches many records", async () => {
    mockedGetJson
      .mockResolvedValueOnce({ id: "a", value: 1 })
      .mockResolvedValueOnce({ id: "b", value: 2 });
    await expect(fetchCatalogs(["a", "b"])).resolves.toEqual([
      { id: "a", value: 1 },
      { id: "b", value: 2 },
    ]);
  });
});
