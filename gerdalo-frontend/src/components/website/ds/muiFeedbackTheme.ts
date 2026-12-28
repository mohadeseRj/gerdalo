import type { Components, Theme } from "@mui/material/styles";

/** Alert, Skeleton, IconButton defaults for the public website theme. */
export const websiteFeedbackOverrides = {
  MuiPaper: {
    styleOverrides: {
      rounded: {
        borderRadius: "var(--radius-md)",
      },
    },
  },

  MuiCard: {
    styleOverrides: {
      root: {
        borderRadius: "var(--radius-lg)",
      },
    },
  },

  MuiMenu: {
    styleOverrides: {
      paper: {
        boxShadow: "var(--shadow-float)",
      },
      list: {
        padding: 6,
      },
    },
  },

  MuiMenuItem: {
    styleOverrides: {
      root: {
        borderRadius: "calc(var(--radius-md) - 6px)",
      },
    },
  },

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
        boxShadow: "var(--shadow-float)",
        backgroundImage: "none",
      },
      paperFullScreen: {
        borderRadius: 0,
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
        backgroundColor: "var(--paper-0)",
        boxShadow: "none",
        border: "1px solid var(--line)",
        borderRadius: "var(--radius-md) !important",
        overflow: "hidden",
        "&::before": { display: "none" },
        "&:not(:last-of-type)": {
          marginBottom: 10,
        },
      },
    },
  },

  MuiAccordionSummary: {
    styleOverrides: {
      root: {
        backgroundColor: "var(--paper-100)",
        minHeight: 52,
        paddingInline: 16,
        transition: "background-color 160ms ease",
        "&:hover": {
          backgroundColor: "color-mix(in srgb, var(--ink-900) 4%, var(--paper-100))",
        },
        "&.Mui-expanded": {
          backgroundColor: "color-mix(in srgb, var(--yellow-100) 70%, var(--paper-100))",
          borderBottom: "1px solid var(--line)",
        },
        "&.Mui-focusVisible": {
          backgroundColor: "color-mix(in srgb, var(--yellow-100) 55%, var(--paper-100))",
        },
      },
      content: {
        margin: "14px 0",
        "&.Mui-expanded": {
          margin: "14px 0",
        },
      },
      expandIconWrapper: {
        color: "var(--ink-700)",
      },
    },
  },

  MuiAccordionDetails: {
    styleOverrides: {
      root: {
        padding: "16px 18px 18px",
        backgroundColor: "var(--paper-0)",
      },
    },
  },
} satisfies Partial<Components<Theme>>;
