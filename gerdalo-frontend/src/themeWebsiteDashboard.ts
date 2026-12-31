"use client";

import { createTheme, PaletteOptions, type PaletteMode } from "@mui/material/styles";
import { muiButtonIconOverrides } from "@/lib/create-app-theme";
import { DARK_MODE } from "@/lib/dark-mode-colors";

/** Use global CSS font */
const fontFamily = "var(--fontFamily)";

interface CustomPaletteOptions extends PaletteOptions {
  orange: {
    main: string;
    50: string;
    100: string;
    500: string;
    600: string;
    700: string;
  };
  purple: {
    main: string;
    50: string;
    100: string;
    500: string;
    600: string;
    700: string;
  };
}

/**
 * Website Dashboard theme — purple as primary (distinct from main app green).
 */
export function createDashboardTheme(
  direction: "ltr" | "rtl" = "rtl",
  mode: PaletteMode = "light",
) {
  const isDark = mode === "dark";
  return createTheme({
    direction,
    breakpoints: {
      values: {
        xs: 0,
        sm: 400,
        md: 600,
        xmd: 900,
        lg: 1200,
        xl: 1920,
      },
    },
    palette: {
    mode,
    background: {
      default: isDark ? DARK_MODE.bodyBg : "#F8F5FC",
      paper: isDark ? DARK_MODE.cardBg : "#ffffff",
    },
    text: {
      primary: isDark ? DARK_MODE.bodyColor : "#5B4E6B",
      secondary: isDark ? "#8b93a0" : "#7a6f8a",
    },
    divider: isDark ? DARK_MODE.border : "rgba(91, 78, 107, 0.12)",
    primary: {
      main: "#7c3aed",
      50: isDark ? DARK_MODE.secondary : "#f5f3ff",
      100: isDark ? "#353b45" : "#ede9fe",
      200: "#ddd6fe",
      300: "#c4b5fd",
      400: "#a78bfa",
      500: "#8b5cf6",
      600: "#7c3aed",
      700: "#6d28d9",
      800: "#5b21b6",
    },
    secondary: {
      main: "#0ea5e9",
      100: isDark ? "rgba(14, 165, 233, 0.2)" : "#e0f2fe",
      400: "#38bdf8",
      500: "#0ea5e9",
    },
    success: {
      main: "#10b981",
      50: isDark ? "rgba(16, 185, 129, 0.16)" : "#ecfdf5",
      100: isDark ? "rgba(16, 185, 129, 0.28)" : "#d1fae5",
      300: "#6ee7b7",
      400: "#34d399",
      500: "#10b981",
      600: "#059669",
      700: "#047857",
    },
    info: {
      main: "#0ea5e9",
      100: isDark ? "rgba(14, 165, 233, 0.2)" : "#e0f2fe",
      400: "#38bdf8",
      500: "#0ea5e9",
    },
    warning: {
      main: "#f59e0b",
      50: isDark ? "rgba(245, 158, 11, 0.16)" : "#fffbeb",
      100: isDark ? "rgba(245, 158, 11, 0.28)" : "#fef3c7",
      500: "#f59e0b",
      600: "#d97706",
    },
    error: {
      main: "#ef4444",
      40: isDark ? "rgba(239, 68, 68, 0.22)" : "#fecaca",
      50: isDark ? "rgba(239, 68, 68, 0.16)" : "#fef2f2",
      100: isDark ? "rgba(239, 68, 68, 0.28)" : "#fee2e2",
      150: "#fca5a5",
      200: "#fecaca",
      300: "#f87171",
      500: "#ef4444",
      600: "#dc2626",
      700: "#b91c1c",
    },
    grey: {
      50: isDark ? DARK_MODE.secondary : "#f6f7f9",
      100: isDark ? DARK_MODE.border : "#eceef2",
      200: isDark ? "#454b54" : "#dde0e6",
      300: isDark ? "#6b7280" : "#b1bbc8",
      400: isDark ? "#8b93a0" : "#9497aa",
    },
    orange: {
      main: "#f97316",
      50: isDark ? "rgba(249, 115, 22, 0.16)" : "#fff7ed",
      100: isDark ? "rgba(249, 115, 22, 0.28)" : "#ffedd5",
      500: "#f97316",
      600: "#ea580c",
      700: "#c2410c",
    },
    purple: {
      main: "#7c3aed",
      50: isDark ? DARK_MODE.secondary : "#f5f3ff",
      100: isDark ? "#353b45" : "#ede9fe",
      500: "#8b5cf6",
      600: "#7c3aed",
      700: "#6d28d9",
    },
  } as CustomPaletteOptions,
  typography: {
    fontFamily,
    fontSize: 12.3,
  },
  components: {
    MuiButton: {
      styleOverrides: {
        ...muiButtonIconOverrides.styleOverrides,
        root: { ...muiButtonIconOverrides.styleOverrides.root, borderRadius: "var(--panel-radius-control)" },
      },
    },
    MuiPaper: { styleOverrides: { rounded: { borderRadius: "var(--panel-radius-card)" } } },
    MuiDialog: {
      styleOverrides: {
        paper: { borderRadius: "var(--panel-radius-dialog)" },
        paperFullScreen: { borderRadius: 0 },
      },
    },
    MuiOutlinedInput: { styleOverrides: { root: { borderRadius: "var(--panel-radius-control)" } } },
    MuiAccordion: { defaultProps: { square: true } },
    MuiAccordionSummary: {
      styleOverrides: {
        root: ({ theme }) => ({
          "&:hover": {
            backgroundColor: theme.palette.action.hover,
          },
        }),
      },
    },
    MuiMenuItem: {
      styleOverrides: {
        root: ({ theme }) => ({
          "&:hover": {
            backgroundColor: theme.palette.action.hover,
          },
        }),
      },
    },
    MuiTextField: {
      styleOverrides: {
        root: {
          "& .MuiInputBase-root::before": {
            border: "none !important",
            borderBottom: "none !important",
          },
          "& .MuiInputBase-root:hover::before": {
            border: "none !important",
            borderBottom: "none !important",
          },
          "& .MuiInputBase-root:hover:not(.Mui-disabled, .Mui-error)::before": {
            border: "none !important",
            borderBottom: "none !important",
          },
          "& .MuiInputBase-root::after": {
            border: "none !important",
            borderBottom: "none !important",
          },
          "& .MuiInputBase-root:focus::after": {
            border: "none !important",
            borderBottom: "none !important",
          },
        },
      },
    },
    MuiInput: {
      styleOverrides: {
        root: {
          "&::before": { border: "none !important", borderBottom: "none !important" },
          "&:hover::before": { border: "none !important", borderBottom: "none !important" },
          "&:hover:not(.Mui-disabled, .Mui-error)::before": { border: "none !important", borderBottom: "none !important" },
          "&::after": { border: "none !important", borderBottom: "none !important" },
          "&:focus::after": { border: "none !important", borderBottom: "none !important" },
        },
      },
    },
    MuiFilledInput: {
      styleOverrides: {
        root: {
          "&::before": { border: "none !important", borderBottom: "none !important" },
          "&:hover::before": { border: "none !important", borderBottom: "none !important" },
          "&:hover:not(.Mui-disabled, .Mui-error)::before": { border: "none !important", borderBottom: "none !important" },
          "&::after": { border: "none !important", borderBottom: "none !important" },
          "&:focus::after": { border: "none !important", borderBottom: "none !important" },
          "&.Mui-focused::after": { border: "none !important", borderBottom: "none !important" },
        },
      },
    },
  },
  });
}

const themeWebsiteDashboard = createDashboardTheme();

export default themeWebsiteDashboard;
