import { OrdersLedger } from "../src/orders/orders";
import { formatCents } from "@/shared/money";

describe("orders snapshot", () => {
  it("renders a stable summary", () => {
    const ledger = new OrdersLedger();
    ledger.record("Alpha", 1250);
    ledger.record("Beta", 375);
    expect({
      area: "orders",
      total: formatCents(ledger.total()),
      summary: ledger.describe(),
    }).toMatchSnapshot();
  });
});
