export type ThemeColorToken = {
  key: string;
  label: string;
};

export type ThemeColorGroup = {
  id: string;
  label: string;
  tokens: ThemeColorToken[];
};

export const DESIGN_SYSTEM_COLOR_GROUPS: ThemeColorGroup[] = [
  {
    id: "background",
    label: "Background",
    tokens: [{ key: "background.default", label: "Default" }],
  },
  {
    id: "text",
    label: "Text",
    tokens: [{ key: "text.primary", label: "Primary" }],
  },
  {
    id: "primary",
    label: "Primary",
    tokens: [
      { key: "primary.main", label: "Main" },
      { key: "primary.50", label: "50" },
      { key: "primary.100", label: "100" },
      { key: "primary.200", label: "200" },
      { key: "primary.300", label: "300" },
      { key: "primary.400", label: "400" },
      { key: "primary.500", label: "500" },
      { key: "primary.600", label: "600" },
      { key: "primary.700", label: "700" },
      { key: "primary.800", label: "800" },
    ],
  },
  {
    id: "secondary",
    label: "Secondary",
    tokens: [
      { key: "secondary.main", label: "Main" },
      { key: "secondary.100", label: "100" },
      { key: "secondary.400", label: "400" },
      { key: "secondary.500", label: "500" },
    ],
  },
  {
    id: "success",
    label: "Success",
    tokens: [
      { key: "success.main", label: "Main" },
      { key: "success.50", label: "50" },
      { key: "success.100", label: "100" },
      { key: "success.300", label: "300" },
      { key: "success.400", label: "400" },
      { key: "success.500", label: "500" },
      { key: "success.600", label: "600" },
      { key: "success.700", label: "700" },
    ],
  },
  {
    id: "info",
    label: "Info",
    tokens: [
      { key: "info.main", label: "Main" },
      { key: "info.100", label: "100" },
      { key: "info.400", label: "400" },
      { key: "info.500", label: "500" },
    ],
  },
  {
    id: "warning",
    label: "Warning",
    tokens: [
      { key: "warning.main", label: "Main" },
      { key: "warning.50", label: "50" },
      { key: "warning.100", label: "100" },
      { key: "warning.500", label: "500" },
      { key: "warning.600", label: "600" },
    ],
  },
  {
    id: "error",
    label: "Error",
    tokens: [
      { key: "error.main", label: "Main" },
      { key: "error.40", label: "40" },
      { key: "error.50", label: "50" },
      { key: "error.100", label: "100" },
      { key: "error.150", label: "150" },
      { key: "error.200", label: "200" },
      { key: "error.300", label: "300" },
      { key: "error.500", label: "500" },
      { key: "error.600", label: "600" },
      { key: "error.700", label: "700" },
    ],
  },
  {
    id: "grey",
    label: "Grey",
    tokens: [
      { key: "grey.25", label: "25" },
      { key: "grey.50", label: "50" },
      { key: "grey.100", label: "100" },
      { key: "grey.200", label: "200" },
      { key: "grey.300", label: "300" },
      { key: "grey.400", label: "400" },
    ],
  },
  {
    id: "orange",
    label: "Orange",
    tokens: [
      { key: "orange.main", label: "Main" },
      { key: "orange.50", label: "50" },
      { key: "orange.100", label: "100" },
      { key: "orange.500", label: "500" },
      { key: "orange.600", label: "600" },
      { key: "orange.700", label: "700" },
    ],
  },
  {
    id: "purple",
    label: "Purple",
    tokens: [
      { key: "purple.main", label: "Main" },
      { key: "purple.50", label: "50" },
      { key: "purple.100", label: "100" },
      { key: "purple.500", label: "500" },
      { key: "purple.600", label: "600" },
      { key: "purple.700", label: "700" },
    ],
  },
];

export const DEFAULT_THEME_COLORS: Record<string, string> = {
  "background.default": "#ffffff",
  "text.primary": "#083D3D",
  "primary.main": "#083D3D",
  "primary.50": "#e8f2f2",
  "primary.100": "#d1e5e5",
  "primary.200": "#a3cbcb",
  "primary.300": "#75b1b1",
  "primary.400": "#479797",
  "primary.500": "#083D3D",
  "primary.600": "#063131",
  "primary.700": "#052525",
  "primary.800": "#031818",
  "secondary.main": "#3584FC",
  "secondary.100": "#DAEBFF",
  "secondary.400": "#3584fc",
  "secondary.500": "#3584fc",
  "success.main": "#25B003",
  "success.50": "#EEFFE5",
  "success.100": "#D8FFC8",
  "success.300": "#82fc5a",
  "success.400": "#37d80a",
  "success.500": "#37d80a",
  "success.600": "#25b003",
  "success.700": "#1e8308",
  "info.main": "#0dcaf0",
  "info.100": "#daebff",
  "info.400": "#5da8ff",
  "info.500": "#0dcaf0",
  "warning.main": "#ffc107",
  "warning.50": "#fff8e1",
  "warning.100": "#ffc10726",
  "warning.500": "#ffc107",
  "warning.600": "#ffb300",
  "error.main": "#FF4023",
  "error.40": "#ffcea9",
  "error.50": "#ffe1dd",
  "error.100": "#ffe8d4",
  "error.150": "#ffa294",
  "error.200": "#FFC8C0",
  "error.300": "#ffaa72",
  "error.500": "#FF4023",
  "error.600": "#ec1f00",
  "error.700": "#c52b09",
  "grey.25": "#f5f7fa",
  "grey.50": "#f6f7f9",
  "grey.100": "#eceef2",
  "grey.200": "#dde0e6",
  "grey.300": "#b1bbc8",
  "grey.400": "#9497aa",
  "orange.main": "#F2C94C",
  "orange.50": "#fef9e8",
  "orange.100": "#fdf0c4",
  "orange.500": "#F2C94C",
  "orange.600": "#e0b73a",
  "orange.700": "#c9a12e",
  "purple.main": "#ad63f6",
  "purple.50": "#faf5ff",
  "purple.100": "#f3e8ff",
  "purple.500": "#ad63f6",
  "purple.600": "#9135e8",
  "purple.700": "#7c24cc",
};

export function mergeThemeColors(overrides?: Record<string, string> | null): Record<string, string> {
  if (!overrides) return { ...DEFAULT_THEME_COLORS };
  return { ...DEFAULT_THEME_COLORS, ...overrides };
}

export function flattenPaletteGroups(groups: ThemeColorGroup[], colors: Record<string, string>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const group of groups) {
    for (const token of group.tokens) {
      result[token.key] = colors[token.key] ?? DEFAULT_THEME_COLORS[token.key] ?? "";
    }
  }
  return result;
}
