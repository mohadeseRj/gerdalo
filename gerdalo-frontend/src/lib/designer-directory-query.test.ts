import assert from "node:assert/strict";
import { test } from "node:test";
import {
  designerQueryString, directoryQueryString, openTab, parseDesignerQuery, parseDirectoryQuery,
} from "./designer-directory-query.ts";

test("designer directory omits defaults and preserves search, order and pagination in the URL", () => {
  assert.equal(directoryQueryString(parseDirectoryQuery({ page: "1", sort: "newest" })), "");
  const query = parseDirectoryQuery({ q: " a & b ", sort: "popular", page: "2" });
  assert.deepEqual(query, { q: "a & b", sort: "popular", specialty: [], page: 2 });
  assert.equal(directoryQueryString(query), "?q=a+%26+b&sort=popular&page=2");
});

test("designer directory keeps several fields and drops unknown ones", () => {
  const query = parseDirectoryQuery({ specialty: "calligraphy,unknown,logo" });
  assert.deepEqual(query.specialty, ["logo", "calligraphy"]);
  assert.equal(directoryQueryString(query), "?specialty=logo%2Ccalligraphy");
});

test("designer directory normalizes malformed and oversized URL inputs", () => {
  assert.deepEqual(parseDirectoryQuery({ q: ["x", "y"], sort: "unknown", page: "10001" }), {
    q: "", sort: "newest", specialty: [], page: 1,
  });
  assert.equal(Array.from(parseDirectoryQuery({ q: "🌿".repeat(150) }).q).length, 100);
});

test("a designer page keeps its tab, order, tag and page in the address", () => {
  const query = parseDesignerQuery({ tab: "designs", sort: "price_asc", tag: " Blue ", page: "3", category: "mugs" });
  assert.equal(designerQueryString(query), "?tag=Blue&tab=designs&sort=price_asc&category=mugs&page=3");
  assert.equal(designerQueryString(parseDesignerQuery({ tab: "nope", sort: "nope" })), "");
});

test("an empty tab is skipped for the first one with content", () => {
  assert.equal(openTab(undefined, { products: 2, designs: 1, collections: 0 }), "products");
  assert.equal(openTab("collections", { products: 0, designs: 1, collections: 0 }), "designs");
  assert.equal(openTab("designs", { products: 2, designs: 1, collections: 0 }), "designs");
  assert.equal(openTab(undefined, { products: 0, designs: 0, collections: 0 }), undefined);
});
