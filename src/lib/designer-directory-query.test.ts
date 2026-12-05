import assert from "node:assert/strict";
import { test } from "node:test";
import { directoryQueryString, parseDirectoryQuery } from "./designer-directory-query.ts";

test("designer directory omits defaults and preserves search, order and pagination in the URL", () => {
  assert.equal(directoryQueryString(parseDirectoryQuery({ page: "1", sort: "newest" })), "");
  const query = parseDirectoryQuery({ q: " a & b ", sort: "popular", page: "2" });
  assert.deepEqual(query, { q: "a & b", sort: "popular", page: 2 });
  assert.equal(directoryQueryString(query), "?q=a+%26+b&sort=popular&page=2");
});

test("designer directory normalizes malformed and oversized URL inputs", () => {
  assert.deepEqual(parseDirectoryQuery({ q: ["x", "y"], sort: "unknown", page: "10001" }), {
    q: "", sort: "newest", page: 1,
  });
  assert.equal(Array.from(parseDirectoryQuery({ q: "🌿".repeat(150) }).q).length, 100);
});
