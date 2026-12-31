import test from "node:test";
import assert from "node:assert/strict";
import { studioPath } from "./studio-path.ts";

test("account links retain tabs, draft identifiers and query strings", () => {
  assert.equal(studioPath("/account/designs/?tab=ready"), "/studio/designs/?tab=ready");
  assert.equal(studioPath("/account/designs/42/"), "/studio/designs/drafts/42/");
  assert.equal(studioPath("/account/design-requests/"), "/studio/design-requests/");
});

test("seller links and buyer drafts resolve to distinct stable destinations", () => {
  assert.equal(studioPath("/studio/designs/42/"), "/studio/designs/selling/42/");
  assert.equal(studioPath("/studio/designs/new/?project=42"), "/studio/designs/selling/new/?project=42");
  for (const path of ["/studio/designs/drafts/42/", "/studio/designs/selling/42/", "/account/orders/", "/editor/", "/cart/"]) {
    assert.equal(studioPath(path), path);
  }
});

test("the application and the public terms retain their query parameters", () => {
  assert.equal(studioPath("/designer-request/?form=1&next=%2Fcheckout%2F"), "/studio/become-designer/?form=1&next=%2Fcheckout%2F");
  assert.equal(studioPath("/designer-request/terms/"), "/designer-guide/terms/");
});
