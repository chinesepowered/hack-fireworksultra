import { slugify } from "../src/helpers";

// This suite was already red before the migration: someone shipped a bad
// expectation and nobody noticed. Capy must detect it at the baseline and
// refuse to burn Nexus Auto tokens chasing a bug it did not cause.
describe("pre-existing failure", () => {
  it("slugifies with the wrong separator", () => {
    expect(slugify("Hello World")).toBe("hello_world");
  });
});
