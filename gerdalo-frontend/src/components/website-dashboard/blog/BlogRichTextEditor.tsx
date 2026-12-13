"use client";

import React from "react";
import RichTextEditor from "@/components/common/RichTextEditor";
import { useTranslations } from "next-intl";

interface BlogRichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: number;
  disabled?: boolean;
}

/** Blog-specific wrapper around the shared RichTextEditor. */
export default function BlogRichTextEditor({
  value,
  onChange,
  placeholder,
  minHeight = 320,
  disabled = false,
}: BlogRichTextEditorProps) {
  const t = useTranslations("common.dashboard");
  return (
    <RichTextEditor
      value={value}
      onChange={onChange}
      placeholder={placeholder ?? t("blog.editor.startWriting")}
      minHeight={minHeight}
      disabled={disabled}
    />
  );
}
