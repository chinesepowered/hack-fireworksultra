import { ShippingLedger } from "../src/shipping/shipping";
import { formatCents } from "@/shared/money";

describe("shipping snapshot", () => {
  it("renders a stable summary", () => {
    const ledger = new ShippingLedger();
    ledger.record("Alpha", 1250);
    ledger.record("Beta", 375);
    expect({
      area: "shipping",
      total: formatCents(ledger.total()),
      summary: ledger.describe(),
    }).toMatchSnapshot();
  });
});
