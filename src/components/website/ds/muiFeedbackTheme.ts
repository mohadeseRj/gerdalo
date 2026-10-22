import type { Components, Theme } from "@mui/material/styles";

/** Alert, Skeleton, IconButton defaults for the public website theme. */
export const websiteFeedbackOverrides = {
  MuiAlert: {
    defaultProps: {
      variant: "standard",
    },
    styleOverrides: {
      root: {
        borderRadius: "var(--radius-md)",
        fontFamily: "inherit",
        letterSpacing: 0,
        alignItems: "center",
        border: "1px solid transparent",
      },
      standardSuccess: {
        backgroundColor: "var(--success-bg)",
        color: "var(--ink-900)",
        borderColor: "color-mix(in srgb, var(--success) 28%, transparent)",
        "& .MuiAlert-icon": { color: "var(--success)" },
      },
      standardError: {
        backgroundColor: "var(--danger-bg)",
        color: "var(--ink-900)",
        borderColor: "color-mix(in srgb, var(--danger) 28%, transparent)",
        "& .MuiAlert-icon": { color: "var(--danger)" },
      },
      standardWarning: {
        backgroundColor: "var(--warning-bg)",
        color: "var(--ink-900)",
        borderColor: "color-mix(in srgb, var(--warning) 28%, transparent)",
        "& .MuiAlert-icon": { color: "var(--warning)" },
      },
      standardInfo: {
        backgroundColor: "var(--neutral-bg)",
        color: "var(--ink-900)",
        borderColor: "color-mix(in srgb, var(--neutral) 28%, transparent)",
        "& .MuiAlert-icon": { color: "var(--ink-700)" },
      },
      message: {
        fontFamily: "inherit",
        letterSpacing: 0,
        lineHeight: 1.55,
      },
    },
  },

  MuiSkeleton: {
    defaultProps: {
      animation: "wave",
    },
    styleOverrides: {
      root: {
        backgroundColor: "color-mix(in srgb, var(--ink-900) 6%, var(--paper-100))",
      },
      rounded: {
        borderRadius: "var(--radius-md)",
      },
    },
  },

  MuiIconButton: {
    defaultProps: {
      disableRipple: true,
    },
    styleOverrides: {
      root: {
        fontFamily: "inherit",
        letterSpacing: 0,
        transition: "background-color 160ms ease, color 160ms ease, border-color 160ms ease",

        "&.Mui-focusVisible": {
          outline: "2px solid var(--ink-900)",
          outlineOffset: 2,
        },

        "&.Mui-disabled": {
          color: "var(--ink-400)",
        },

        "@media (prefers-reduced-motion: reduce)": {
          transition: "none",
        },
      },
    },
  },

  MuiCircularProgress: {
    styleOverrides: {
      colorPrimary: {
        color: "var(--ink-900)",
      },
    },
  },

  MuiDialog: {
    styleOverrides: {
      paper: {
        borderRadius: "var(--radius-lg)",
        boxShadow: "var(--shadow-card)",
        backgroundImage: "none",
      },
    },
  },

  MuiAccordion: {
    defaultProps: {
      disableGutters: true,
      elevation: 0,
    },
    styleOverrides: {
      root: {
        backgroundImage: "none",
        boxShadow: "none",
        "&::before": { display: "none" },
      },
    },
  },
} satisfies Partial<Components<Theme>>;
