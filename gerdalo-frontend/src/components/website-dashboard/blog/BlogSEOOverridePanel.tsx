"use client";

import React, { forwardRef } from "react";
import { SEOOverridePanel, type SEOOverridePanelHandle } from "./SEOOverridePanel";

interface BlogSEOOverridePanelProps {
  blogId: number;
  locale: string;
  onSnack: (message: string, severity: "success" | "error") => void;
  pageTitle?: string;
  pageContent?: string;
  onDirtyChange?: (dirty: boolean) => void;
  hideActions?: boolean;
}

export const BlogSEOOverridePanel = forwardRef<SEOOverridePanelHandle, BlogSEOOverridePanelProps>(
  function BlogSEOOverridePanel({ blogId, locale, onSnack, pageTitle, pageContent, onDirtyChange, hideActions }, ref) {
    return (
      <SEOOverridePanel
        ref={ref}
        entityType="blog_post"
        entityId={blogId}
        locale={locale}
        onSnack={onSnack}
        helperTitle={pageTitle}
        helperContent={pageContent}
        onDirtyChange={onDirtyChange}
        hideActions={hideActions}
      />
    );
  },
);
