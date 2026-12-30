"use client";

import React, { useMemo } from "react";
import { ThemeProvider as MuiThemeProvider } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";
import { createAppTheme } from "@/lib/create-app-theme";
import { DirectionProvider, useDirection } from "@/contexts/DirectionContext";
import { ThemeProvider, useThemeMode } from "@/contexts/ThemeContext";
import type { TextDirection } from "@/types/seo";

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
