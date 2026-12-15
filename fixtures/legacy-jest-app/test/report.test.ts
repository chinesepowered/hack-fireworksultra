import { Cart } from "../src/cart";
import { loadConfig } from "../src/config";
import { renderReceipt } from "../src/report";

describe("report", () => {
  it("renders a stable receipt", () => {
    const cart = new Cart();
    cart.add({ sku: "yuzu", unitCents: 250, quantity: 2 });
    cart.add({ sku: "mug", unitCents: 1500, quantity: 1 });
    expect(renderReceipt(cart, loadConfig())).toMatchSnapshot();
  });
});
