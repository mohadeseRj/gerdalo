import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildRedirectLocation,
  findSEORedirect,
  normalizeRedirectPath,
  redirectStatus,
  toRedirectHref,
  toStoredRedirectPath,
  type SEORedirectRule,
} from "./seo-redirects.ts";

const productionRules: SEORedirectRule[] = [
  {
    id: 2,
    old_url: "https://example.com/کتاب-تئوری-انتخاب/",
    new_url: "/blog/choice-theory-william-glasser",
    code: 308,
  },
  {
    id: 3,
    old_url: "https://example.com/french-learning/تلفظ-فونتیک-زبان-فرانسه/",
    new_url: "/blog/french-pronunciation-phonetics",
    code: 308,
  },
  {
    id: 11,
    old_url: "/بهترین-سریال-های-خارجی",
    new_url: "/blog/best-tv-series",
    code: 308,
  },
  {
    id: 16,
    old_url: "https://example.com/french-learning/صفات-ملکی",
    new_url: "/blog/french-possessive-adjectives",
    code: 308,
  },
];

describe("normalizeRedirectPath", () => {
  it("extracts pathname from absolute old URLs", () => {
    assert.equal(
      normalizeRedirectPath("https://example.com/کتاب-تئوری-انتخاب/"),
      "/کتاب-تئوری-انتخاب"
    );
  });

  it("decodes percent-encoded request paths", () => {
    const encoded =
      "/%DA%A9%D8%AA%D8%A7%D8%A8-%D8%AA%D8%A6%D9%88%D8%B1%DB%8C-%D8%A7%D9%86%D8%AA%D8%AE%D8%A7%D8%A8/";
    assert.equal(normalizeRedirectPath(encoded), "/کتاب-تئوری-انتخاب");
  });

  it("strips trailing slashes and query strings", () => {
    assert.equal(normalizeRedirectPath("/blog/foo/?utm=1"), "/blog/foo");
    assert.equal(normalizeRedirectPath("blog/foo"), "/blog/foo");
  });
});

describe("findSEORedirect", () => {
  it("matches production absolute old_url against a decoded path", () => {
    const match = findSEORedirect("/کتاب-تئوری-انتخاب/", productionRules);
    assert.equal(match?.id, 2);
  });

  it("matches production absolute old_url against an encoded path", () => {
    const encoded =
      "/%DA%A9%D8%AA%D8%A7%D8%A8-%D8%AA%D8%A6%D9%88%D8%B1%DB%8C-%D8%A7%D9%86%D8%AA%D8%AE%D8%A7%D8%A8/";
    const match = findSEORedirect(encoded, productionRules);
    assert.equal(match?.id, 2);
  });

  it("matches nested french-learning paths", () => {
    const match = findSEORedirect(
      "/french-learning/تلفظ-فونتیک-زبان-فرانسه/",
      productionRules
    );
    assert.equal(match?.id, 3);
  });

  it("matches path-only Persian old_url values", () => {
    const match = findSEORedirect("/بهترین-سریال-های-خارجی/", productionRules);
    assert.equal(match?.id, 11);
  });

  it("ignores www vs apex host on stored old_url", () => {
    const match = findSEORedirect(
      "/french-learning/صفات-ملکی",
      productionRules
    );
    assert.equal(match?.id, 16);
  });

  it("skips self-redirects", () => {
    const match = findSEORedirect("/same", [
      { old_url: "/same", new_url: "/same/", code: 308 },
    ]);
    assert.equal(match, null);
  });

  it("does not match the homepage", () => {
    assert.equal(findSEORedirect("/", productionRules), null);
  });
});

describe("buildRedirectLocation", () => {
  it("adds a trailing slash for internal destinations", () => {
    const dest = buildRedirectLocation(
      "/blog/choice-theory-william-glasser",
      "https://www.example.com/کتاب-تئوری-انتخاب/"
    );
    assert.equal(
      dest?.pathname,
      "/blog/choice-theory-william-glasser/"
    );
    assert.equal(dest?.origin, "https://www.example.com");
  });

  it("rejects protocol-relative and non-http schemes", () => {
    assert.equal(
      buildRedirectLocation("//evil.example/phish", "https://www.example.com/old/"),
      null
    );
    assert.equal(
      buildRedirectLocation("javascript:alert(1)", "https://www.example.com/old/"),
      null
    );
  });
});

describe("toRedirectHref", () => {
  it("returns a trailing-slash path", () => {
    assert.equal(toRedirectHref("/blog/best-tv-series"), "/blog/best-tv-series/");
  });
});

describe("helpers", () => {
  it("stores paths without host or trailing slash", () => {
    assert.equal(
      toStoredRedirectPath("https://example.com/کتاب-تئوری-انتخاب/"),
      "/کتاب-تئوری-انتخاب"
    );
  });

  it("maps unknown codes to 308", () => {
    assert.equal(redirectStatus(301), 301);
    assert.equal(redirectStatus(399), 308);
  });
});
it("blog redirect chains keep the first status and cycles leave the path unresolved", () => {
  const first = { old_url: "/en/blog/old", new_url: "/en/blog/new", code: 308 };
  const origin = "https://example.test/en/blog/old/";
  assert.deepEqual(findSEORedirect(first.old_url, [first, { old_url: "/en/blog/new", new_url: "/en/blog", code: 307 }], origin), first);
  assert.equal(findSEORedirect(first.old_url, [first, { old_url: "/en/blog/new", new_url: "/en/blog/old", code: 307 }], origin), null);
});
