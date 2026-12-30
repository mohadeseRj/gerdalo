import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const origin = new URL(process.env.DESIGNER_TEST_ORIGIN ?? "http://127.0.0.1:3186");
assert.ok(["localhost", "127.0.0.1"].includes(origin.hostname));
const words = JSON.parse(await readFile(new URL("../src/dictionaries/fa/designer.json", import.meta.url), "utf8"));
const studio = JSON.parse(await readFile(new URL("../src/dictionaries/fa/studio.json", import.meta.url), "utf8"));
const request = (path, headers) => fetch(new URL(path, origin), { redirect: "manual", headers });
const api = process.env.DESIGNER_TEST_API ? new URL(process.env.DESIGNER_TEST_API) : null;
if (api) assert.ok(["localhost", "127.0.0.1"].includes(api.hostname));

// One sign-in per account: a second code for the same number is throttled for a minute.
const sessions = new Map();
function login(account) {
  if (!sessions.has(account)) sessions.set(account, signIn(account));
  return sessions.get(account);
}

async function signIn(account) {
  const post = async (endpoint, payload) => {
    const response = await fetch(new URL("fa/v1/auth/" + endpoint, api), {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload),
    });
    assert.equal(response.status, 200);
    return response;
  };
  let response;
  if (account === "admin") {
    response = await post("panel/login", {
      phone: process.env.DESIGNER_TEST_ADMIN_PHONE,
      password: process.env.DESIGNER_TEST_ADMIN_PASSWORD,
    });
  } else {
    const phone = "09111112345";
    const sent = await post("otp/send", { phone });
    const challenge = sent.headers.get("x-otp-challenge");
    assert.ok(challenge);
    response = await post("otp/verify", { phone, challenge, otp: process.env.DESIGNER_TEST_OTP });
  }
  const { data } = await response.json();
  assert.ok(data.access_token);
  return { Cookie: `auth_token=${data.access_token}` };
}

test("legacy designer links open the shared marketplace entry", async () => {
  for (const path of ["sign-in", "register"]) {
    const response = await request(`/designer/${path}/`);
    assert.equal(response.status, 307);
    const destination = new URL(response.headers.get("location"), origin);
    assert.equal(destination.pathname, "/login/");
    assert.equal(destination.searchParams.get("designer"), "1");
    assert.equal(destination.searchParams.get("view"), null);
    assert.equal((await request(destination.pathname + destination.search)).status, 200);
  }
});

test("guest studio and profile share marketplace sign-in while admin uses admin sign-in", async () => {
  for (const [path, destination] of [
    ["/studio/terms/", "/login/"],
    ["/account/", "/login/"],
    ["/grdl-pnl/designers/", "/grdl-pnl/"],
  ]) {
    const response = await request(path);
    assert.equal(response.status, 307);
    const target = new URL(response.headers.get("location"), origin);
    assert.equal(target.pathname, destination);
    assert.equal(target.searchParams.get(destination === "/login/" ? "next" : "redirect"), path);
    assert.equal((await request(target.pathname + target.search)).status, 200);
  }
});

test("the English legacy designer login opens the English marketplace entry", async () => {
  const response = await request("/en/designer/sign-in/");
  assert.equal(response.status, 307);
  const destination = new URL(response.headers.get("location"), origin);
  assert.equal(destination.pathname, "/en/login/");
  assert.equal(destination.searchParams.get("designer"), "1");
  assert.equal((await request(destination.pathname + destination.search)).status, 200);
});

test("studio renders the dashboard, rules and own settings only with a designer account", { skip: !api }, async () => {
  const designer = await login("fixture");
  for (const [path, labels] of [
    ["/studio/", [words.dashboard, studio.tutorials, studio.firstDesign, studio.complete, words.notAccepted]],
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
      ["/studio/", "/studio/designs/", "/studio/collections/", "/studio/jobs/", "/studio/sales/", "/studio/earnings/", "/studio/learn/", "/studio/products/", "/studio/taxonomies/", "/studio/settings/", "/account/", "/studio/terms/"]);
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
    assert.match(enHtml.replaceAll("<!-- -->", ""), /0 ready products · 0 designs/);
  assert.match(enHtml, /You&#x27;ll see their work soon/);
  assert.doesNotMatch(enHtml, /09111112345|product-fixture-fa/);
  const disabled = await request("/designers/designer-disabled-fa/");
  // F-525: a stopped designer is a 404 page that leads back to the directory.
  assert.equal(disabled.status, 404);
  assert.match(await disabled.text(), /دیدن طراحان دیگر/);
  const canonical = await request("/en/designers/designer-fixture-fa/");
  assert.equal(canonical.status, 308);
  assert.equal(new URL(canonical.headers.get("location"), origin).pathname, "/en/designers/designer-fixture-en/");
  assert.equal((await request("/designers/designer-pending-fa/")).status, 404);
});
