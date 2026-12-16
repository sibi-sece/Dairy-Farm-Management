import assert from "node:assert/strict";
import test from "node:test";
import { calculateInventoryAfterSale } from "./goatInventory.js";

test("calculates adult and kid sale counts independently", () => {
  assert.equal(calculateInventoryAfterSale(15, 3), 12);
  assert.equal(calculateInventoryAfterSale(8, 2), 6);
  assert.equal(calculateInventoryAfterSale(12, 3, "reversal"), 15);
});

test("rejects overselling and invalid sale quantities", () => {
  assert.throws(
    () => calculateInventoryAfterSale(2, 3),
    /only 2 goats are available/,
  );
  for (const quantity of [0, -1, 1.5, Number.NaN]) {
    assert.throws(
      () => calculateInventoryAfterSale(15, quantity),
      /positive whole number/,
    );
  }
});
