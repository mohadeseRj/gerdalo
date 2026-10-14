import { createTheme, PaletteOptions, type PaletteMode } from "@mui/material/styles";
import { DEFAULT_THEME_COLORS, mergeThemeColors } from "@/lib/design-system/default-colors";

const fontFamily = "var(--fontFamily)";

interface CustomPaletteOptions extends PaletteOptions {
  orange: Record<string | number, string>;
  purple: Record<string | number, string>;
}

function setNestedColor(target: Record<string, unknown>, path: string, value: string) {
  const [group, shade] = path.split(".");
  if (!group || !shade) return;
  if (!target[group]) target[group] = {};
  (target[group] as Record<string, string>)[shade] = value;
}

function buildPalette(colorMap: Record<string, string>): CustomPaletteOptions {
  const palette: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(colorMap)) {
    setNestedColor(palette, key, value);
  }
  return palette as unknown as CustomPaletteOptions;
}

const buttonIconReset = {
  margin: 0,
  marginLeft: "0 !important",
  marginRight: "0 !important",
  marginInlineStart: 0,
  marginInlineEnd: 0,
  "&.MuiButton-iconSizeSmall, &.MuiButton-iconSizeMedium, &.MuiButton-iconSizeLarge": {
    margin: 0,
    marginLeft: "0 !important",
    marginRight: "0 !important",
    marginInlineStart: 0,
    marginInlineEnd: 0,
  },
};

export const muiButtonIconOverrides = {
  styleOverrides: {
    root: {
      gap: 8,
    },
    startIcon: buttonIconReset,
    endIcon: buttonIconReset,
  },
};

const componentOverrides = {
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
  MuiButton: muiButtonIconOverrides,
};

const PUBLIC_DARK_SURFACES = {
  background: {
    default: "#161411",
    paper: "#1E1A15",
  },
  text: {
    primary: "#F3EDE1",
    secondary: "#A89F90",
  },
  divider: "rgba(243,237,225,0.12)",
  grey: {
    50: "#1C1914",
    100: "#241F18",
    200: "#2E2820",
    300: "#4A4338",
    400: "#8A8274",
  },
} as const;

export function createAppTheme(
  themeColors?: Record<string, string> | null,
  direction: "ltr" | "rtl" = "rtl",
  mode: PaletteMode = "light",
) {
  const merged = mergeThemeColors(themeColors);
  const palette = buildPalette(merged);
  return createTheme({
    direction,
    breakpoints: {
      values: {
        xs: 0,
        sm: 600,
        md: 900,
        xmd: 1024,
        lg: 1200,
        xl: 1536,
      },
    },
    palette: {
      mode,
      ...palette,
      ...(mode === "dark"
        ? {
            ...PUBLIC_DARK_SURFACES,
            primary: {
              ...palette.primary,
              50: "#2a2410",
              100: "#3d3420",
            },
          }
        : {}),
    },
    typography: {
      fontFamily,
      fontSize: 12.3,
    },
    components: componentOverrides,
  });
}

export const defaultAppTheme = createAppTheme(DEFAULT_THEME_COLORS);
