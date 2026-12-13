import { applyDirectionToRoot, normalizeDir } from "@/lib/tiptap-text-direction";

const STYLE_KEEP = new Set(["text-align", "direction", "color", "background-color"]);
const CLASS_STYLE_KEEP = new Set([
  "font-weight",
  "font-style",
  "text-decoration",
  "text-decoration-line",
  "color",
  "background-color",
  "text-align",
  "direction",
]);
const ATTR_KEEP: Record<string, Set<string>> = {
  A: new Set(["href", "title", "target", "rel", "dir"]),
  IMG: new Set(["src", "alt", "title", "width", "height", "dir"]),
  FIGURE: new Set(["dir"]),
  FIGCAPTION: new Set(["dir"]),
  TD: new Set(["colspan", "rowspan", "dir", "align"]),
  TH: new Set(["colspan", "rowspan", "dir", "align"]),
  IFRAME: new Set(["src", "width", "height", "allow", "allowfullscreen", "frameborder", "title"]),
};
const GLOBAL_ATTR_KEEP = new Set(["dir", "align", "style", "href", "src", "alt", "title", "colspan", "rowspan"]);
const REMOVE_TAGS = new Set(["STYLE", "SCRIPT", "META", "LINK", "TITLE", "NOSCRIPT", "HEAD"]);
const UNWRAP_TAGS = new Set(["FONT"]);
const BLOCK_TAGS = new Set(["P", "H1", "H2", "H3", "H4", "H5", "H6", "LI", "BLOCKQUOTE", "DIV", "TD", "TH", "PRE"]);

function parseClipboardHtml(html: string): { root: HTMLElement; doc: Document; bodyDir: "ltr" | "rtl" | null } | null {
  if (!html || typeof DOMParser === "undefined") return null;

  const looksLikeDocument = /<(?:html|body)[\s>]/i.test(html);
  const doc = new DOMParser().parseFromString(looksLikeDocument ? html : `<div id="paste-root">${html}</div>`, "text/html");
  const root = looksLikeDocument ? doc.body : doc.getElementById("paste-root");
  if (!root) return null;

  const bodyDir =
    normalizeDir(doc.body.getAttribute("dir")) ||
    normalizeDir(doc.documentElement.getAttribute("dir")) ||
    normalizeDir(doc.body.style.direction);

  return { root, doc, bodyDir };
}

function unwrapElement(el: Element) {
  const parent = el.parentNode;
  if (!parent) {
    el.remove();
    return;
  }
  while (el.firstChild) parent.insertBefore(el.firstChild, el);
  parent.removeChild(el);
}

function wrapContents(el: HTMLElement, tag: string) {
  const upper = tag.toUpperCase();
  if (!el.childNodes.length) return;
  if (el.childNodes.length === 1 && el.firstElementChild?.tagName === upper) return;
  if (el.tagName === upper) return;

  const wrapper = el.ownerDocument.createElement(tag);
  while (el.firstChild) wrapper.appendChild(el.firstChild);
  el.appendChild(wrapper);
}

function compactCssValue(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, "");
}

function isNearBlackOrWhite(r: number, g: number, b: number) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max <= 48 || min >= 240;
}

function parseCssColor(value: string): [number, number, number] | null {
  const v = compactCssValue(value);
  const hex = v.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/);
  if (hex) {
    const h = hex[1];
    if (h.length === 3) {
      return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)];
    }
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  const rgb = v.match(/^rgba?\((\d+),(\d+),(\d+)/);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  return null;
}

function isDefaultColor(value: string) {
  const v = compactCssValue(value);
  if (
    !v ||
    v === "black" ||
    v === "windowtext" ||
    v === "currentcolor" ||
    v === "inherit" ||
    v === "initial" ||
    v === "unset" ||
    v === "#000" ||
    v === "#000000" ||
    v === "#111" ||
    v === "#111111" ||
    v === "white" ||
    v === "#fff" ||
    v === "#ffffff" ||
    /^rgba?\(0,0,0/.test(v) ||
    /^rgba?\(255,255,255/.test(v)
  ) {
    return true;
  }
  const rgb = parseCssColor(v);
  return rgb ? isNearBlackOrWhite(rgb[0], rgb[1], rgb[2]) : false;
}

function isDefaultBackground(value: string) {
  const v = compactCssValue(value);
  return (
    !v ||
    v === "transparent" ||
    v === "none" ||
    v === "inherit" ||
    v === "initial" ||
    v === "unset" ||
    v === "white" ||
    v === "#fff" ||
    v === "#ffffff" ||
    /^rgba?\(255,255,255/.test(v) ||
    /^rgba\(0,0,0,0/.test(v)
  );
}

function isBoldWeight(value: string) {
  const v = value.trim().toLowerCase();
  if (v === "bold" || v === "bolder") return true;
  const num = Number.parseInt(v, 10);
  return Number.isFinite(num) && num >= 600;
}

function isNormalWeight(value: string) {
  const v = value.trim().toLowerCase();
  if (!v || v === "normal" || v === "inherit" || v === "initial" || v === "unset" || v === "lighter") return true;
  const num = Number.parseInt(v, 10);
  return Number.isFinite(num) && num < 600;
}

function isGoogleDocsBoldWrapper(el: HTMLElement) {
  const tag = el.tagName;
  if (tag !== "B" && tag !== "STRONG") return false;
  const id = el.getAttribute("id") || "";
  if (id.startsWith("docs-internal-guid")) return true;
  return el.style.fontWeight !== "" && isNormalWeight(el.style.fontWeight);
}

function applyClipboardClassStyles(root: HTMLElement, doc: Document) {
  const classStyles = new Map<string, Record<string, string>>();
  const styleEls = Array.from(doc.querySelectorAll("style"));

  for (const styleEl of styleEls) {
    const css = styleEl.textContent || "";
    const ruleRe = /\.([a-zA-Z0-9_-]+)\s*\{([^}]+)\}/g;
    let match = ruleRe.exec(css);
    while (match) {
      const className = match[1];
      const props = classStyles.get(className) ?? {};
      for (const decl of match[2].split(";")) {
        const colon = decl.indexOf(":");
        if (colon < 0) continue;
        const prop = decl.slice(0, colon).trim().toLowerCase();
        const value = decl.slice(colon + 1).trim();
        if (!CLASS_STYLE_KEEP.has(prop) || !value) continue;
        props[prop] = value;
      }
      classStyles.set(className, props);
      match = ruleRe.exec(css);
    }
  }

  if (!classStyles.size) return;

  for (const el of Array.from(root.querySelectorAll<HTMLElement>("[class]"))) {
    for (const cls of Array.from(el.classList)) {
      const props = classStyles.get(cls);
      if (!props) continue;
      for (const [prop, value] of Object.entries(props)) {
        if (!el.style.getPropertyValue(prop)) el.style.setProperty(prop, value);
      }
    }
  }
}

function promoteInlineStyles(el: HTMLElement) {
  const weight = el.style.fontWeight;
  const fontStyle = el.style.fontStyle;
  const decoration = `${el.style.textDecoration} ${el.style.textDecorationLine}`.toLowerCase();

  if (isBoldWeight(weight) && el.tagName !== "STRONG" && el.tagName !== "B") {
    wrapContents(el, "strong");
  }
  if ((fontStyle === "italic" || fontStyle === "oblique") && el.tagName !== "EM" && el.tagName !== "I") {
    wrapContents(el, "em");
  }
  if (decoration.includes("underline") && el.tagName !== "U") {
    wrapContents(el, "u");
  }
  if (decoration.includes("line-through") && el.tagName !== "S" && el.tagName !== "STRIKE" && el.tagName !== "DEL") {
    wrapContents(el, "s");
  }
}

function cleanStyle(el: HTMLElement) {
  if (el.tagName === "IMG") return;
  if (el.tagName === "TABLE" || el.tagName === "THEAD" || el.tagName === "TBODY" || el.tagName === "TR" || el.tagName === "TH" || el.tagName === "TD") {
    el.removeAttribute("style");
    return;
  }

  const kept: string[] = [];
  for (const name of Array.from(el.style)) {
    const key = name.toLowerCase();
    if (!STYLE_KEEP.has(key)) continue;

    const value = el.style.getPropertyValue(name);
    if (key === "color" && isDefaultColor(value)) continue;
    if (key === "background-color" && isDefaultBackground(value)) continue;
    if (!value) continue;
    kept.push(`${key}: ${value}`);
  }

  if (kept.length) el.setAttribute("style", kept.join("; "));
  else el.removeAttribute("style");
}

function cleanAttributes(el: HTMLElement) {
  const allowed = ATTR_KEEP[el.tagName] ?? GLOBAL_ATTR_KEEP;
  for (const attr of Array.from(el.attributes)) {
    const name = attr.name.toLowerCase();
    if (name.startsWith("on")) {
      el.removeAttribute(attr.name);
      continue;
    }
    if (name === "class" || name === "id" || name === "lang" || name.startsWith("data-") || name.startsWith("mso-")) {
      el.removeAttribute(attr.name);
      continue;
    }
    if (!allowed.has(name) && !allowed.has(attr.name)) {
      el.removeAttribute(attr.name);
    }
  }
}

function isYoutubeIframe(el: HTMLElement) {
  const src = el.getAttribute("src") || "";
  return /youtube\.com|youtu\.be/i.test(src);
}

function shouldUnwrapSpan(el: HTMLElement) {
  if (el.tagName !== "SPAN") return false;
  return !el.getAttribute("style") && !el.getAttribute("dir");
}

function removeComments(root: HTMLElement) {
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_COMMENT);
  const comments: Comment[] = [];
  let node = walker.nextNode();
  while (node) {
    comments.push(node as Comment);
    node = walker.nextNode();
  }
  comments.forEach((comment) => comment.remove());
}

function normalizePastedDom(root: HTMLElement) {
  removeComments(root);

  const elements = Array.from(root.querySelectorAll<HTMLElement>("*"));
  for (let i = elements.length - 1; i >= 0; i -= 1) {
    const el = elements[i];
    const tag = el.tagName.toUpperCase();

    if (REMOVE_TAGS.has(tag)) {
      el.remove();
      continue;
    }

    if (tag === "IFRAME" && !isYoutubeIframe(el)) {
      el.remove();
      continue;
    }

    if (UNWRAP_TAGS.has(tag) || tag.includes(":")) {
      if (tag === "FONT") {
        const color = el.getAttribute("color") || el.style.color;
        if (color && !isDefaultColor(color)) {
          const span = el.ownerDocument.createElement("span");
          span.style.color = color;
          while (el.firstChild) span.appendChild(el.firstChild);
          el.parentNode?.replaceChild(span, el);
          continue;
        }
      }
      unwrapElement(el);
      continue;
    }

    if (tag === "A" && !el.getAttribute("href")) {
      unwrapElement(el);
      continue;
    }

    if (isGoogleDocsBoldWrapper(el)) {
      unwrapElement(el);
      continue;
    }

    promoteInlineStyles(el);
    cleanStyle(el);
    cleanAttributes(el);

    if (shouldUnwrapSpan(el) && !BLOCK_TAGS.has(tag)) {
      unwrapElement(el);
    }
  }
}

export function transformPastedHtml(html: string): string {
  const parsed = parseClipboardHtml(html);
  if (!parsed) return html;

  applyClipboardClassStyles(parsed.root, parsed.doc);
  normalizePastedDom(parsed.root);
  applyDirectionToRoot(parsed.root, parsed.bodyDir);
  return parsed.root.innerHTML;
}
