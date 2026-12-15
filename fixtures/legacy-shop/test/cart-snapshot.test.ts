import { CartLedger } from "../src/cart/cart";
import { formatCents } from "@/shared/money";

describe("cart snapshot", () => {
  it("renders a stable summary", () => {
    const ledger = new CartLedger();
    ledger.record("Alpha", 1250);
    ledger.record("Beta", 375);
    expect({
      area: "cart",
      total: formatCents(ledger.total()),
      summary: ledger.describe(),
    }).toMatchSnapshot();
  });
});
