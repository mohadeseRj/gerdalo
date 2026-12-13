"use client";

import { type ReactNode, useMemo } from "react";
import { ThemeProvider as MuiThemeProvider } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";
import { createDashboardTheme } from "@/themeWebsiteDashboard";
import { useThemeMode } from "@/contexts/ThemeContext";
import { useDirection } from "@/contexts/DirectionContext";

export default function PanelMuiTheme({ children }: { children: ReactNode }) {
  const { direction } = useDirection();
  const { isDarkMode } = useThemeMode();
  const theme = useMemo(
    () => createDashboardTheme(direction, isDarkMode ? "dark" : "light"),
    [direction, isDarkMode],
  );

  return (
    <MuiThemeProvider theme={theme}>
      <CssBaseline enableColorScheme />
      {children}
    </MuiThemeProvider>
  );
}
