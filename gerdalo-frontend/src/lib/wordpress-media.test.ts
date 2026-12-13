import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isStaticPublicAssetPath,
  rewriteWordpressMediaHtml,
  rewriteWordpressMediaUrl,
} from "./wordpress-media.ts";

describe("rewriteWordpressMediaUrl", () => {
  it("maps absolute WordPress uploads to a same-origin path", () => {
    assert.equal(
      rewriteWordpressMediaUrl("https://example.com/wp-content/uploads/2021/02/breaking-bad.jpg"),
      "/wp-content/uploads/2021/02/breaking-bad.jpg",
    );
  });

  it("maps www, http, and protocol-relative hosts", () => {
    assert.equal(
      rewriteWordpressMediaUrl("http://www.example.com/wp-content/uploads/2018/08/google-adwords.jpg"),
      "/wp-content/uploads/2018/08/google-adwords.jpg",
    );
    assert.equal(
      rewriteWordpressMediaUrl("//example.com/wp-content/uploads/2022/03/French-Months-of-the-Year.mp3"),
      "/wp-content/uploads/2022/03/French-Months-of-the-Year.mp3",
    );
  });

  it("keeps query strings and decoded Unicode names", () => {
    assert.equal(
      rewriteWordpressMediaUrl(
        "https://example.com/wp-content/uploads/2021/02/%D8%B3%D8%B1%DB%8C%D8%A7%D9%84-breaking-bad.jpg?ver=2",
      ),
      "/wp-content/uploads/2021/02/سریال-breaking-bad.jpg?ver=2",
    );
  });

  it("leaves new media CDN URLs and relative paths unchanged", () => {
    assert.equal(
      rewriteWordpressMediaUrl("https://media.example.com/storage/images/2026/08/photo.webp"),
      "https://media.example.com/storage/images/2026/08/photo.webp",
    );
    assert.equal(
      rewriteWordpressMediaUrl("/wp-content/uploads/2018/08/google-adwords.jpg"),
      "/wp-content/uploads/2018/08/google-adwords.jpg",
    );
  });
});

describe("rewriteWordpressMediaHtml", () => {
  it("rewrites img src and srcset in stored WordPress HTML", () => {
    const html = `
      <img src="https://example.com/wp-content/uploads/2021/02/foo.jpg" alt="foo">
      <img srcset="https://example.com/wp-content/uploads/2021/02/foo-300x200.jpg 300w, https://example.com/wp-content/uploads/2021/02/foo.jpg 1024w">
      <a href="https://example.com/wp-content/uploads/2022/03/guide.pdf">PDF</a>
      <img src="https://media.example.com/storage/images/new.webp">
    `;
    const rewritten = rewriteWordpressMediaHtml(html);
    assert.match(rewritten, /src="\/wp-content\/uploads\/2021\/02\/foo.jpg"/);
    assert.match(
      rewritten,
      /srcset="\/wp-content\/uploads\/2021\/02\/foo-300x200.jpg 300w, \/wp-content\/uploads\/2021\/02\/foo.jpg 1024w"/,
    );
    assert.match(rewritten, /href="\/wp-content\/uploads\/2022\/03\/guide.pdf"/);
    assert.match(rewritten, /src="https:\/\/media.example.com\/storage\/images\/new.webp"/);
  });
});

describe("isStaticPublicAssetPath", () => {
  it("treats WordPress uploads and other public files as static", () => {
    assert.equal(isStaticPublicAssetPath("/wp-content/uploads/2018/08/google-adwords.jpg"), true);
    assert.equal(isStaticPublicAssetPath("/wp-content/uploads/2021/02/سریال-بریکینگ-بد-breaking-bad.jpg"), true);
    assert.equal(isStaticPublicAssetPath("/images/logo.svg"), true);
    assert.equal(isStaticPublicAssetPath("/logo.png"), true);
    assert.equal(isStaticPublicAssetPath("/blog/best-tv-series/"), false);
    assert.equal(isStaticPublicAssetPath("/about/"), false);
  });
});
