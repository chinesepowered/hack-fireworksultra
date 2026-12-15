import { CatalogLedger } from "../src/catalog/catalog";
import { formatCents } from "@/shared/money";

describe("catalog snapshot", () => {
  it("renders a stable summary", () => {
    const ledger = new CatalogLedger();
    ledger.record("Alpha", 1250);
    ledger.record("Beta", 375);
    expect({
      area: "catalog",
      total: formatCents(ledger.total()),
      summary: ledger.describe(),
    }).toMatchSnapshot();
  });
});
