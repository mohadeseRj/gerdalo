import type { Components, Theme } from "@mui/material/styles";

// اگر قبلاً در پروژه تعریف شده، دوباره اضافه نکن.
declare module "@mui/material/Button" {
  interface ButtonPropsVariantOverrides {
    dark: true;
    soft: true;
  }
}

const iconReset = {
  margin: "0 !important",
  flexShrink: 0,
  "& > *:nth-of-type(1)": {
    fontSize: "inherit",
  },
};

// هر variant فقط رنگ حالت‌های مختلف خودش را مشخص می‌کند.
const colors = (background: string, hover: string, active: string, foreground = "var(--ink-900)", border = "transparent", hoverBorder = border) => ({
  "--btn-bg": background,
  "--btn-hover": hover,
  "--btn-active": active,
  "--btn-color": foreground,
  "--btn-border": border,
  "--btn-hover-border": hoverBorder,
});

export const websiteButtonOverrides = {
  defaultProps: {
    disableElevation: true,
    disableRipple: true,
  },

  styleOverrides: {
    root: {
      ...colors("transparent", "var(--paper-100)", "var(--line)"),

      // برای دکمه‌های متنی و variantهای سفارشی هم اعمال می‌شود.
      minWidth: 0,
      minHeight: 46,
      padding: "10px 22px",
      gap: 8,

      fontFamily: "inherit",
      fontSize: 14,
      fontWeight: 600,
      lineHeight: 1.6,
      letterSpacing: 0,
      textTransform: "none",

      borderRadius: "var(--radius-button)",

      // اولویت کافی در برابر استایل داخلی variantهای MUI
      "&&": {
        color: "var(--btn-color)",
        backgroundColor: "var(--btn-bg)",
        backgroundImage: "none",
        border: "1px solid var(--btn-border)",
        boxShadow: "none",

        transition: "background-color 200ms var(--ease-soft), border-color 200ms var(--ease-soft), transform 160ms var(--ease-soft)",

        "@media (hover: hover)": {
          "&:hover": {
            color: "var(--btn-color)",
            backgroundColor: "var(--btn-hover)",
            borderColor: "var(--btn-hover-border)",
            boxShadow: "none",
          },
        },

        "&:active": {
          backgroundColor: "var(--btn-active)",
          transform: "scale(0.98)",
          boxShadow: "none",
        },

        "&.Mui-focusVisible": {
          outline: "2px solid var(--ink-900)",
          outlineOffset: 3,
        },

        "&.Mui-disabled": {
          color: "var(--ink-400)",
          backgroundColor: "var(--paper-100)",
          borderColor: "var(--line)",
          boxShadow: "none",
          transform: "none",
        },

        "@media (prefers-reduced-motion: reduce)": {
          transition: "none",

          "&:active": {
            transform: "none",
          },
        },
      },
    },

    startIcon: iconReset,
    endIcon: iconReset,

    sizeSmall: {
      minHeight: 36,
      padding: "6px 14px",
      fontSize: 12.5,
      gap: 6,
      borderRadius: "var(--radius-button-sm)",

      "& .MuiButton-startIcon, & .MuiButton-endIcon": {
        fontSize: 16,
      },
    },

    sizeMedium: {
      minHeight: 46,
      padding: "10px 22px",
      fontSize: 14,

      "& .MuiButton-startIcon, & .MuiButton-endIcon": {
        fontSize: 18,
      },
    },

    sizeLarge: {
      minHeight: 54,
      padding: "13px 28px",
      fontSize: 15,
      gap: 10,
      borderRadius: "var(--radius-button-lg)",

      "& .MuiButton-startIcon, & .MuiButton-endIcon": {
        fontSize: 20,
      },
    },

    // اقدام اصلی: زرد یکدست، بدون درخشش و سایه رنگی
    contained: colors(
      "var(--yellow-500)",
      "color-mix(in srgb, var(--yellow-500) 93%, var(--ink-900))",
      "color-mix(in srgb, var(--yellow-500) 86%, var(--ink-900))",
      "var(--on-yellow)",
    ),

    // اقدام فرعی: سفید با حاشیه ظریف
    outlined: colors(
      "var(--paper-0)",
      "var(--paper-100)",
      "color-mix(in srgb, var(--paper-100) 94%, var(--ink-900))",
      "var(--ink-900)",
      "color-mix(in srgb, var(--ink-900) 16%, var(--paper-0))",
      "color-mix(in srgb, var(--ink-900) 30%, var(--paper-0))",
    ),

    // اقدام کم‌اهمیت‌تر
    text: {
      ...colors("transparent", "color-mix(in srgb, var(--ink-900) 4%, transparent)", "color-mix(in srgb, var(--ink-900) 7%, transparent)"),
      paddingInline: 12,

      "&&.Mui-disabled": {
        backgroundColor: "transparent",
        borderColor: "transparent",
      },
    },
  },

  variants: [
    {
      props: { variant: "dark" },
      style: colors("var(--ink-900)", "var(--ink-700)", "var(--ink-900)", "var(--paper-0)"),
    },
    {
      props: { variant: "soft" },
      style: colors(
        "var(--yellow-100)",
        "color-mix(in srgb, var(--yellow-500) 22%, var(--paper-0))",
        "color-mix(in srgb, var(--yellow-500) 32%, var(--paper-0))",
      ),
    },
  ],
} satisfies Components<Theme>["MuiButton"];
