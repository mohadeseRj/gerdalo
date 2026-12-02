import assert from "node:assert/strict";
import { test } from "node:test";
import { estimatedProductPrices, productSteps, stepForProductField } from "./designer-product-form.ts";

test("the six wizard steps send each server validation error back to its input", () => {
  assert.deepEqual(productSteps, ["type", "design", "models", "share", "texts", "review"]);
  const fields = ["product_type", "design_version_id", "model_ids.0", "share_toman", "translations.fa.name", "terms"];
  assert.deepEqual(fields.map(stepForProductField), [0, 1, 2, 3, 4, 5]);
});

test("price estimates include only selected variants and preserve whole toman values", () => {
  const models = [
    { id: 1, name: "Mug", variants: [{ id: 10, name: "Classic", base_price_toman: 50000 }] },
    { id: 2, name: "Tee", variants: [{ id: 20, name: "Cotton", base_price_toman: 99000 }] },
  ];
  assert.deepEqual(estimatedProductPrices(models, [2], 12750), [{ id: 20, label: "Tee · Cotton", base: 99000, total: 111750 }]);
  assert.deepEqual(estimatedProductPrices(models, [1, 2], 12.5), []);
  assert.deepEqual(estimatedProductPrices(models, [1], Number.MAX_SAFE_INTEGER), []);
});
