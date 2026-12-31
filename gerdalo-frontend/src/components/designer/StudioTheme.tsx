"use client";

import { useMemo, type ReactNode } from "react";
import { GlobalStyles } from "@mui/material";
import { createTheme, ThemeProvider } from "@mui/material/styles";
import { useThemeMode } from "@/contexts/ThemeContext";
import { useDirection } from "@/contexts/DirectionContext";
import { studioColors } from "@/lib/design-system/studio-colors";
import { createAppTheme } from "@/lib/create-app-theme";

export default function StudioTheme({ children }: { children: ReactNode }) {
  const { direction } = useDirection();
  const { isDarkMode } = useThemeMode();
  const colors = studioColors[isDarkMode ? "dark" : "light"];
  const theme = useMemo(() => {
    const base = createAppTheme(null, direction, isDarkMode ? "dark" : "light");
    return createTheme(base, {
      palette: {
        background: { default: colors.bg, paper: colors.paper },
        text: { primary: colors.ink, secondary: colors.muted },
        divider: colors.line,
        primary: { contrastText: colors.onAccent },
      },
      typography: { fontFamily: "var(--font-sans)", fontSize: 14 },
      components: {
        MuiPaper: { styleOverrides: { rounded: { borderRadius: "var(--radius-lg)" } } },
        MuiCheckbox: { styleOverrides: { root: {
          color: colors.muted,
          "& .MuiSvgIcon-root": { fontSize: 28 },
        } } },
        MuiButton: { styleOverrides: { root: {
          fontSize: 16,
          minHeight: 44,
          "&&.Mui-disabled": { backgroundColor: "var(--studio-disabled)", color: colors.muted, borderColor: "transparent" },
        } } },
        MuiIconButton: { styleOverrides: { root: { color: colors.ink, minWidth: 44, minHeight: 44 } } },
        MuiOutlinedInput: { styleOverrides: { root: { borderRadius: "var(--radius-sm)" } } },
      },
    });
  }, [direction, isDarkMode, colors]);
  return <ThemeProvider theme={theme}>
    <GlobalStyles styles={{ "body:has(.studio-shell)": {
      "--studio-paper": colors.paper,
      "--studio-bg": colors.bg,
      "--studio-line": colors.line,
      "--studio-ink": colors.ink,
      "--studio-muted": colors.muted,
      "--studio-on-accent": colors.onAccent,
    } }} />
    {children}
  </ThemeProvider>;
}
