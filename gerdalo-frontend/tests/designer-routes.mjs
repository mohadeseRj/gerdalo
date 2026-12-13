import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const origin = new URL(process.env.DESIGNER_TEST_ORIGIN ?? "http://127.0.0.1:3186");
assert.ok(["localhost", "127.0.0.1"].includes(origin.hostname));
const words = JSON.parse(await readFile(new URL("../src/dictionaries/fa/designer.json", import.meta.url), "utf8"));
const request = (path, headers) => fetch(new URL(path, origin), { redirect: "manual", headers });
const api = process.env.DESIGNER_TEST_API ? new URL(process.env.DESIGNER_TEST_API) : null;
if (api) assert.ok(["localhost", "127.0.0.1"].includes(api.hostname));

async function login(account) {
  const response = await fetch(new URL("fa/v1/auth/login", api), {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ email: `designer-test-${account}@example.test`, password: "Designer-fixture-123" }),
  });
  assert.equal(response.status, 200);
  const { data } = await response.json();
  assert.ok(data.access_token);
  return { Cookie: `auth_token=${data.access_token}` };
}

test("legacy designer links open the shared marketplace entry", async () => {
  for (const [path, view] of [["sign-in", null], ["register", "register"]]) {
    const response = await request(`/designer/${path}/`);
    assert.equal(response.status, 307);
    const destination = new URL(response.headers.get("location"), origin);
    assert.equal(destination.pathname, "/account-access/");
    assert.equal(destination.searchParams.get("redirect"), "/account/");
    assert.equal(destination.searchParams.get("view"), view);
    assert.equal((await request(destination.pathname + destination.search)).status, 200);
  }
});

test("guest studio and profile share marketplace sign-in while admin uses admin sign-in", async () => {
  for (const [path, destination] of [
    ["/studio/terms/", "/account-access/"],
    ["/account/", "/account-access/"],
    ["/grdl-pnl/designers/", "/authentication/sign-in/"],
  ]) {
    const response = await request(path);
    assert.equal(response.status, 307);
    assert.equal(new URL(response.headers.get("location"), origin).pathname, destination);
  }
});

test("the English legacy designer login opens the English marketplace entry", async () => {
  const response = await request("/en/designer/sign-in/");
  assert.equal(response.status, 307);
  assert.equal(new URL(response.headers.get("location"), origin).pathname, "/en/account-access/");
});

test("studio renders the dashboard, rules and own settings only with a designer account", { skip: !api }, async () => {
  const designer = await login("fixture");
  for (const [path, labels] of [
    ["/studio/", [words.dashboard, ...Object.values(words.counts), words.notAccepted]],
    ["/studio/terms/", [words.terms, words.acceptTerms, "موقت"]],
    ["/studio/settings/", [words.settings, words.profile, words.about, words.phone, words.changePassword, words.avatarHelp]],
    ["/studio/taxonomies/", [words.dashboard]],
  ]) {
    const response = await request(path, designer);
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /<html[^>]+lang="fa"[^>]+dir="rtl"/);
    const navigation = html.match(/<nav[^>]*class="[^"]*sidebar-inner[^"]*"[^>]*>(.*?)<\/nav>/s);
    assert.ok(navigation, "The studio uses the shared panel navigation");
    assert.deepEqual([...navigation[1].matchAll(/href="([^"]+)"/g)].map(([, href]) => href),
      ["/studio/", "/studio/products/", "/studio/taxonomies/", "/studio/settings/", "/studio/terms/"]);
    for (const label of labels) assert.ok(html.includes(label), `${path} is missing ${label}`);
  }
  const admin = await login("admin");
  assert.equal((await request("/studio/settings/", admin)).status, 307);
  assert.equal((await request("/grdl-pnl/designers/", designer)).status, 307);
});

test("public designer page uses localized slugs, formats the biography and never exposes contact", { skip: !api }, async () => {
  const fa = await request("/designers/designer-fixture-fa/");
  assert.equal(fa.status, 200);
  const faHtml = await fa.text();
  assert.match(faHtml, /<strong>زندگی‌نامه<\/strong>/);
  assert.match(faHtml, /href="\/products\/product-fixture-fa\//);
  assert.doesNotMatch(faHtml, /09111112345|designer-test-fixture@example\.test/);
  const en = await request("/en/designers/designer-fixture-en/");
  assert.equal(en.status, 200);
  const enHtml = await en.text();
  assert.match(enHtml, /<strong>biography<\/strong>/);
  assert.match(enHtml, /There are no published products in this language/);
  assert.doesNotMatch(enHtml, /09111112345|product-fixture-fa/);
  const disabled = await request("/designers/designer-disabled-fa/");
  assert.equal(disabled.status, 200);
  assert.match(await disabled.text(), /ناموجود/);
  assert.equal((await request("/en/designers/designer-fixture-fa/")).status, 404);
  assert.equal((await request("/designers/designer-pending-fa/")).status, 404);
});
