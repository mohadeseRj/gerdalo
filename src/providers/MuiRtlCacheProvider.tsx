"use client";

import { AppRouterCacheProvider } from "@mui/material-nextjs/v16-appRouter";
import rtlPlugin from "stylis-plugin-rtl";
import type { ReactNode } from "react";

export default function MuiRtlCacheProvider({ children }: { children: ReactNode }) {
  return (
    <AppRouterCacheProvider
      options={{
        enableCssLayer: true,
        key: "muirtl",
        stylisPlugins: [rtlPlugin],
      }}>
      {children}
    </AppRouterCacheProvider>
  );
}
