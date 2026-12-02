import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const origin = new URL(process.env.DESIGNER_TEST_ORIGIN ?? "http://127.0.0.1:3186");
assert.ok(["localhost", "127.0.0.1"].includes(origin.hostname));
const words = JSON.parse(await readFile(new URL("../src/dictionaries/fa/designer.json", import.meta.url), "utf8"));
const request = (path, headers) => fetch(new URL(path, origin), { redirect: "manual", headers });

test("designer sign-in and registration are independent, labelled Persian forms", async () => {
  for (const [path, title, fields] of [
    ["sign-in", words.signIn, ["email", "password"]],
    ["register", words.register, ["first_name", "last_name", "email", "password", "password_confirmation"]],
  ]) {
    const response = await request(`/designer/${path}/`);
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /<html[^>]+lang="fa"[^>]+dir="rtl"/);
    assert.ok(html.includes(title));
    for (const field of fields) {
      assert.match(html, new RegExp(`<label[^>]+for="designer-${field}"`));
      assert.match(html, new RegExp(`<input[^>]+name="${field}"`));
    }
    assert.doesNotMatch(html, /name="(?:type|designer_status|role_ids)"/);
  }
});

test("guest studio redirects to designer login while guest admin redirects to admin login", async () => {
  for (const [path, destination] of [
    ["/studio/terms/", "/designer/sign-in/"],
    ["/grdl-pnl/designers/", "/authentication/sign-in/"],
  ]) {
    const response = await request(path);
    assert.equal(response.status, 307);
    assert.equal(new URL(response.headers.get("location"), origin).pathname, destination);
  }
});

test("the English-prefixed designer login canonicalizes to the Persian route", async () => {
  const response = await request("/en/designer/sign-in/");
  assert.equal(response.status, 308);
  assert.equal(new URL(response.headers.get("location"), origin).pathname, "/designer/sign-in/");
});
