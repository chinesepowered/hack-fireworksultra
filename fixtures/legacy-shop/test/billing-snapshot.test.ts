import { BillingLedger } from "../src/billing/billing";
import { formatCents } from "@/shared/money";

describe("billing snapshot", () => {
  it("renders a stable summary", () => {
    const ledger = new BillingLedger();
    ledger.record("Alpha", 1250);
    ledger.record("Beta", 375);
    expect({
      area: "billing",
      total: formatCents(ledger.total()),
      summary: ledger.describe(),
    }).toMatchSnapshot();
  });
});
