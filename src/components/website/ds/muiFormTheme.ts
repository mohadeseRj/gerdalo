import type { Components, Theme } from "@mui/material/styles";

const underlineKill = {
  "&::before": { border: "none", borderBottom: "none", display: "none" },
  "&:hover::before": { border: "none", borderBottom: "none", display: "none" },
  "&:hover:not(.Mui-disabled, .Mui-error)::before": {
    border: "none",
    borderBottom: "none",
    display: "none",
  },
  "&::after": { border: "none", borderBottom: "none", display: "none" },
  "&:focus::after": { border: "none", borderBottom: "none", display: "none" },
  "&.Mui-focused::after": { border: "none", borderBottom: "none", display: "none" },
} as const;

const autofillReset = {
  "&:-webkit-autofill, &:-webkit-autofill:hover, &:-webkit-autofill:focus, &:-webkit-autofill:active": {
    WebkitBoxShadow: "0 0 0 1000px var(--paper-100) inset",
    WebkitTextFillColor: "var(--ink-900)",
    caretColor: "var(--ink-900)",
    transition: "background-color 99999s ease-in-out 0s",
  },
} as const;

/** Shared TextField / input defaults for the public website theme. */
export const websiteFormOverrides = {
  MuiTextField: {
    defaultProps: {
      variant: "outlined",
    },
    styleOverrides: {
      root: {
        "& .MuiFormHelperText-root": {
          textAlign: "start",
          marginInline: 0,
          marginTop: 6,
        },
      },
    },
  },

  MuiInputLabel: {
    styleOverrides: {
      root: {
        fontFamily: "inherit",
        letterSpacing: 0,
        "&.Mui-focused": {
          color: "var(--ink-900)",
        },
      },
    },
  },

  MuiFormHelperText: {
    styleOverrides: {
      root: {
        fontFamily: "inherit",
        letterSpacing: 0,
        textAlign: "start",
        marginInline: 0,
      },
    },
  },

  MuiOutlinedInput: {
    styleOverrides: {
      root: {
        borderRadius: "var(--radius-md)",
        backgroundColor: "var(--paper-0)",
        fontFamily: "inherit",
        letterSpacing: 0,
        transition: "background-color 160ms ease",

        "& .MuiOutlinedInput-notchedOutline": {
          borderColor: "var(--line)",
          transition: "border-color 160ms ease",
        },

        "@media (hover: hover)": {
          "&:hover:not(.Mui-disabled):not(.Mui-error) .MuiOutlinedInput-notchedOutline": {
            borderColor: "color-mix(in srgb, var(--ink-900) 28%, var(--line))",
          },
        },

        "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
          borderColor: "var(--ink-900)",
          borderWidth: 1,
        },

        "&.Mui-error .MuiOutlinedInput-notchedOutline": {
          borderColor: "var(--danger)",
        },

        "&.Mui-disabled": {
          backgroundColor: "var(--paper-100)",
          "& .MuiOutlinedInput-notchedOutline": {
            borderColor: "var(--line)",
          },
        },
      },
      input: {
        textAlign: "start",
        ...autofillReset,
      },
    },
  },

  MuiFilledInput: {
    styleOverrides: {
      root: {
        ...underlineKill,
        borderRadius: "var(--radius-md)",
        border: "1px solid var(--line)",
        backgroundColor: "var(--paper-100)",
        overflow: "hidden",
        fontFamily: "inherit",
        letterSpacing: 0,
        transition: "background-color 160ms ease, border-color 160ms ease",

        "@media (hover: hover)": {
          "&:hover:not(.Mui-disabled)": {
            backgroundColor: "var(--paper-100)",
            borderColor: "color-mix(in srgb, var(--ink-900) 22%, var(--line))",
          },
        },

        "&.Mui-focused": {
          backgroundColor: "var(--paper-0)",
          borderColor: "var(--ink-900)",
        },

        "&.Mui-error": {
          borderColor: "var(--danger)",
        },

        "&.Mui-disabled": {
          backgroundColor: "var(--paper-100)",
          borderColor: "var(--line)",
        },
      },
      input: {
        textAlign: "start",
        paddingTop: 14,
        paddingBottom: 14,
        ...autofillReset,
      },
    },
  },

  MuiInput: {
    styleOverrides: {
      root: underlineKill,
    },
  },
} satisfies Partial<Components<Theme>>;
