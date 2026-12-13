"use client";

import { mergeAttributes } from "@tiptap/core";
import Image from "@tiptap/extension-image";
import { ReactNodeViewRenderer } from "@tiptap/react";
import ImageCaptionView from "@/components/common/tiptap/ImageCaptionView";

function readImgAttrs(img: HTMLImageElement | null) {
  if (!img?.getAttribute("src")) return false as const;
  return {
    src: img.getAttribute("src"),
    alt: img.getAttribute("alt"),
    title: img.getAttribute("title"),
    caption: img.getAttribute("data-caption")?.trim() || null,
  };
}

export const ImageWithCaption = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      caption: {
        default: null,
        parseHTML: (element) => {
          if (element.tagName === "FIGURE") {
            return (
              element.querySelector("figcaption")?.textContent?.trim() ||
              element.getAttribute("data-caption") ||
              null
            );
          }
          return element.getAttribute("data-caption");
        },
        renderHTML: (attributes) => {
          const caption = typeof attributes.caption === "string" ? attributes.caption.trim() : "";
          return caption ? { "data-caption": caption } : {};
        },
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: "figure",
        getAttrs: (element) => {
          if (!(element instanceof HTMLElement)) return false;
          const imgAttrs = readImgAttrs(element.querySelector("img"));
          if (!imgAttrs) return false;
          return {
            ...imgAttrs,
            caption:
              element.querySelector("figcaption")?.textContent?.trim() ||
              element.getAttribute("data-caption") ||
              imgAttrs.caption ||
              null,
          };
        },
      },
      {
        tag: this.options.allowBase64 ? "img[src]" : 'img[src]:not([src^="data:"])',
        getAttrs: (element) => {
          if (!(element instanceof HTMLElement) || element.closest("figure")) return false;
          return readImgAttrs(element as HTMLImageElement);
        },
      },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    const captionText = typeof node.attrs.caption === "string" ? node.attrs.caption.trim() : "";
    const { caption: _caption, ...imgAttrs } = HTMLAttributes;
    const img = ["img", mergeAttributes(this.options.HTMLAttributes, imgAttrs)];
    if (captionText) {
      return ["figure", { "data-caption": captionText }, img, ["figcaption", {}, captionText]];
    }
    return ["figure", {}, img];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ImageCaptionView);
  },
});
