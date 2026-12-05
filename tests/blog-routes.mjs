// Run against a local build and a local API seeded with DemoBlogSeeder.
import assert from "node:assert/strict";

const origin = new URL(process.env.BLOG_TEST_ORIGIN ?? "http://127.0.0.1:3146");
assert.ok(["localhost", "127.0.0.1"].includes(origin.hostname));

async function page(path, status = 200) {
  const response = await fetch(new URL(path, origin), { redirect: "manual" });
  const body = await response.text();
  assert.equal(response.status, status, `Unexpected status for ${path}`);
  return { body, response };
}

const { body: fa } = await page("/blog/demo-blog-farsi-guide/");
assert.match(fa, /dir="rtl"/);
assert.match(fa, /href="#blog-[^"]+"/);
for (const [, id] of fa.matchAll(/href="#(blog-[^"]+)"/g)) {
  assert.ok(fa.includes(`id="${id}"`), `Missing a heading for ${id}`);
}
assert.equal([...fa.matchAll(/<h1(?:\s|>)/g)].length, 1);
assert.match(fa, /alt="تصویر نمونهٔ مقاله" loading="lazy"/);
assert.match(fa, /class="tableWrapper" tabindex="0"/);
const schemas = [...fa.matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g)]
  .map(([, payload]) => JSON.parse(payload));
assert.ok(schemas.some(schema => schema["@type"] === "Article" && schema.inLanguage === "fa"));
assert.ok(schemas.some(schema => schema["@type"] === "BreadcrumbList" && schema.itemListElement.at(-1).name.includes("نمونه")));
assert.ok(schemas.some(schema => schema["@type"] === "FAQPage" && schema.mainEntity.length === 1));
assert.match(fa, /property="og:type" content="article"/);
assert.match(fa, /href="\/products\/demo-blog-product\//);
assert.match(fa, /href="\/blog\/demo-blog-noindex\//);
assert.doesNotMatch(fa, /hreflang="en" href="[^"]*demo-blog-farsi-guide/);

const { body: en } = await page("/en/blog/demo-blog-english-guide/");
assert.match(en, /dir="ltr"/);
assert.match(en, /Sample: Gift ideas/);
assert.doesNotMatch(en, /راهنمای انتخاب هدیه/);
await page("/en/blog/demo-blog-farsi-guide/", 404);
await page("/blog/demo-blog-draft/", 404);
await page("/blog/this-article-does-not-exist/", 404);

const { body: noindex } = await page("/blog/demo-blog-noindex/");
assert.match(noindex, /name="robots" content="noindex/);
assert.doesNotMatch(noindex, /href="\/products\/demo-blog-product-draft\//);
const { body: sitemap } = await page("/sitemap.xml");
assert.match(sitemap, /\/blog\/demo-blog-farsi-guide\//);
assert.match(sitemap, /\/en\/blog\/demo-blog-english-guide\//);
assert.doesNotMatch(sitemap, /demo-blog-(?:draft|noindex|removed)/);

const { response: redirect } = await page("/blog/demo-blog-removed/", 308);
assert.equal(new URL(redirect.headers.get("location"), origin).pathname, "/blog/demo-blog-farsi-guide/");

const { body: listing } = await page("/blog/");
assert.match(listing, /href="\/blog\/demo-blog-farsi-guide\//);
assert.match(listing, /href="\/blog\/category\/demo-blog-guides\//);
assert.doesNotMatch(listing, /href="\/blog\/demo-blog-(?:draft|removed)\//);
const { body: category } = await page("/blog/category/demo-blog-guides/");
assert.match(category, /demo-blog-farsi-guide/);
assert.doesNotMatch(category, /demo-blog-english-guide/);
const { body: home } = await page("/");
assert.match(home, /href="\/blog\/demo-blog-farsi-guide\//);
console.log("Blog routes, schema, locale visibility, sitemap, home cards and redirect passed.");
