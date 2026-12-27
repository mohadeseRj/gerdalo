import test from "node:test";
import assert from "node:assert/strict";
import { accountMenu } from "./account-menu.ts";

test("buyer and seller menus follow the same order and replace only the seller action", () => {
  const buyer = accountMenu(false);
  const seller = accountMenu(true);
  assert.deepEqual(buyer.map(item => item.id), [
    "dashboard", "profile", "addresses", "orders", "designs", "requests",
    "favorites", "reviews", "notifications", "seller",
  ]);
  assert.deepEqual(buyer.slice(0, -1), seller.slice(0, -1));
  assert.equal(buyer.at(-1)?.href, "/designer-request/");
  assert.equal(seller.at(-1)?.href, "/studio/");
});
