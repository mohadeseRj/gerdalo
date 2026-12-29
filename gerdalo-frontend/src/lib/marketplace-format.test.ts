import test from "node:test";
import assert from "node:assert/strict";
import { normalizeNumber, normalizeInput, formatMarketplaceDate, nationalIdDigits } from "./marketplace-format.ts";

test("numeric input and Persian spelling", () => {
  for (const phone of ["۰۹۱۲ ۳۴۵", "٠٩١٢٣٤٥", "0912345"]) assert.equal(normalizeNumber(phone), "0912345");
  assert.equal(normalizeInput("  يك   كتاب  "), "یک کتاب");
  assert.equal(normalizeInput("كود‌  ۱۲٣"), "کود‌ 123");
  assert.equal(normalizeNumber("  ۰٫۷  "), "0.7");
});

test("one instant, two calendars", () => {
  const value = "2026-03-21T00:00:00Z";
  assert.match(formatMarketplaceDate(value, "fa"), /۱۴۰۵/);
  assert.match(formatMarketplaceDate(value, "en"), /2026/);
});

test("a national ID field keeps at most ten digits", () => {
  assert.equal(nationalIdDigits("abc12x۳۴-5 "), "12345");
  assert.equal(nationalIdDigits("001-234 ab 999999999"), "0012349999");
});
