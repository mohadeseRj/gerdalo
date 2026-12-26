import test from "node:test";
import assert from "node:assert/strict";
import { safeLoginPath } from "./login-path.ts";

test("login keeps internal destinations including query and fragment", () => {
  for (const path of ["/", "/products/sku/?size=L#review", "/checkout/?step=2", "/editor/?draft=5", "/removed"]) {
    assert.equal(safeLoginPath(path), true);
  }
});

test("login rejects external, malformed and recursive destinations", () => {
  for (const path of [null, "https://example.org", "//example.org", "/\\example.org", "/%2fexample.org", "/%5cexample.org", "/%00", "/login/", "/en/login", "/%zz"]) {
    assert.equal(safeLoginPath(path), false);
  }
});
