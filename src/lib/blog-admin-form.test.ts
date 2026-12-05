import { strict as assert } from "node:assert";
import { test } from "node:test";
import { moveBlogProduct, parseFaqOrder } from "./blog-admin-form.ts";

test("FAQ position supports keyboard input and empty positions", () => {
  assert.equal(parseFaqOrder(" 3 "), 3);
  assert.equal(parseFaqOrder(""), null);
  assert.equal(parseFaqOrder("-1"), undefined);
  assert.equal(parseFaqOrder("1.5"), undefined);
});

test("reordering featured products preserves selection and respects the list boundaries", () => {
  const ids = [12, 4, 19];
  assert.deepEqual(moveBlogProduct(ids, 1, -1), [4, 12, 19]);
  assert.deepEqual(moveBlogProduct(ids, 1, 1), [12, 19, 4]);
  assert.deepEqual(moveBlogProduct(ids, 2, 1), ids);
  assert.deepEqual(ids, [12, 4, 19]);
});
