"use client";

import React, { useMemo } from "react";
import { ThemeProvider as MuiThemeProvider } from "@mui/material/styles";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/routing";
import { Alert, Box, Button } from "@mui/material";
import CssBaseline from "@mui/material/CssBaseline";
import { createAppTheme } from "@/lib/create-app-theme";
import { DirectionProvider, useDirection } from "@/contexts/DirectionContext";
import { ThemeProvider, useThemeMode } from "@/contexts/ThemeContext";
import type { TextDirection } from "@/types/seo";

function ScriptNotice() {
  const pathname = usePathname();
  const app = useTranslations("common.app");
  const products = useTranslations("common.products");
  const section = pathname.split("/")[1];
  if (!["login", "cart", "checkout", "account", "editor", "studio", "grdl-pnl", "authentication", "designer-request"].includes(section)) {
    return null;
  }

  return <noscript>
    <Box sx={{ maxWidth: 640, mx: "auto", px: 2, pt: 10, pb: 2 }}>
      <Alert severity="info" action={<Button component={Link} href="/products">{products("breadcrumbProducts")}</Button>}>
        {app("scriptsRequired")}
      </Alert>
    </Box>
  </noscript>;
}

function RootMuiTheme({ children }: { children: React.ReactNode }) {
  const { direction } = useDirection();
  const { isDarkMode } = useThemeMode();
  const theme = useMemo(
    () => createAppTheme(null, direction, isDarkMode ? "dark" : "light"),
    [direction, isDarkMode],
  );

  return (
    <MuiThemeProvider theme={theme}>
      <CssBaseline enableColorScheme />
      <ScriptNotice />
      {children}
    </MuiThemeProvider>
  );
}

export default function RootThemeProvider({
  direction,
  initialDark,
  children,
}: {
  direction: TextDirection;
  initialDark: boolean;
  children: React.ReactNode;
}) {
  return (
    <ThemeProvider initialDark={initialDark}>
      <DirectionProvider direction={direction}>
        <RootMuiTheme>{children}</RootMuiTheme>
      </DirectionProvider>
    </ThemeProvider>
  );
}
