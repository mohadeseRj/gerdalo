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
  "text.primary": "#29251d",
  "primary.main": "#ffd700",
  "primary.50": "#fffef5",
  "primary.100": "#fff9d6",
  "primary.200": "#fff0a8",
  "primary.300": "#ffe66e",
  "primary.400": "#ffdd33",
  "primary.500": "#ffd700",
  "primary.600": "#e6c200",
  "primary.700": "#b89700",
  "primary.800": "#8a7100",
  "secondary.main": "#5c4a1f",
  "secondary.100": "#f5efd6",
  "secondary.400": "#8a7128",
  "secondary.500": "#5c4a1f",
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
  "warning.main": "#f0b400",
  "warning.50": "#fff8e1",
  "warning.100": "#ffd70026",
  "warning.500": "#f0b400",
  "warning.600": "#d9a200",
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
  "grey.25": "#faf7ef",
  "grey.50": "#f6f3eb",
  "grey.100": "#ece8df",
  "grey.200": "#ddd6c8",
  "grey.300": "#b1a898",
  "grey.400": "#948b7a",
  "orange.main": "#f0b400",
  "orange.50": "#fff8e1",
  "orange.100": "#ffefb8",
  "orange.500": "#f0b400",
  "orange.600": "#d9a200",
  "orange.700": "#b88700",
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
