import test from "node:test";
import assert from "node:assert/strict";
import { accountMenu } from "./account-menu.ts";

test("the account menu ends with the studio for every marketplace user", () => {
  assert.deepEqual(accountMenu().map(item => item.href), [
    "/account/profile/", "/account/addresses/", "/account/orders/",
    "/account/favorites/", "/account/reviews/", "/account/notifications/", "/studio/",
  ]);
});
