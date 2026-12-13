"use client";

import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { useTranslations } from "next-intl";

export default function ImageCaptionView({ node, updateAttributes, selected }: NodeViewProps) {
  const t = useTranslations("common.shared.richText");
  const caption = typeof node.attrs.caption === "string" ? node.attrs.caption : "";

  return (
    <NodeViewWrapper
      as="figure"
      data-rte-image=""
      className={selected ? "ProseMirror-selectednode" : undefined}
      style={{ margin: "0.75em 0" }}
    >
      <img
        src={node.attrs.src}
        alt={node.attrs.alt || ""}
        title={node.attrs.title || ""}
        draggable={false}
        style={{
          width: "100%",
          maxWidth: "100%",
          height: "auto",
          aspectRatio: "16 / 9",
          objectFit: "cover",
          objectPosition: "center",
          display: "block",
          borderRadius: 6,
        }}
      />
      <input
        type="text"
        value={caption}
        placeholder={t("fields.imageCaption")}
        onChange={(e) => updateAttributes({ caption: e.target.value })}
        onBlur={(e) => updateAttributes({ caption: e.target.value.trim() || null })}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") e.preventDefault();
        }}
        style={{
          display: "block",
          width: "100%",
          marginTop: 8,
          border: "none",
          outline: "none",
          background: "transparent",
          textAlign: "center",
          fontSize: "0.85rem",
          lineHeight: 1.5,
          color: "inherit",
          opacity: caption ? 1 : 0.55,
        }}
      />
    </NodeViewWrapper>
  );
}
