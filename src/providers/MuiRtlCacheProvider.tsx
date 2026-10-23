"use client";

import { AppRouterCacheProvider } from "@mui/material-nextjs/v16-appRouter";
import rtlPlugin from "@mui/stylis-plugin-rtl";
import type { ReactNode } from "react";
import type { TextDirection } from "@/types/seo";

export default function MuiRtlCacheProvider({
  children,
  direction = "rtl",
}: {
  children: ReactNode;
  direction?: TextDirection;
}) {
  const isRtl = direction === "rtl";

  return (
    <AppRouterCacheProvider
      options={{
        enableCssLayer: true,
        key: isRtl ? "muirtl" : "mui",
        stylisPlugins: isRtl ? [rtlPlugin] : [],
      }}>
      {children}
    </AppRouterCacheProvider>
  );
}
