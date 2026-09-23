/**
 * Gerdalo design-system tokens.
 * Maps to canonical CSS variables in `src/styles/design-tokens.css`.
 */

/* ---------------------------------- Colors --------------------------------- */

/** Primary text / dark chrome */
export const INK = "var(--ink-900)";
/** Brand accent (logo mark, solid tags, primary fills) */
export const GREEN = "var(--yellow-500)";
export const TEAL = GREEN;
export const FOREST = GREEN;
/** Brand yellow accent (badges, markers, active states) */
export const YELLOW = "var(--yellow-500)";
export const ORANGE = YELLOW;
/** Soft paper surface for cards / soft sections */
export const CREAM = "var(--paper-100)";
/** Soft paper used for large soft areas */
export const SOFT = "var(--paper-100)";
/** Page / elevated surface */
export const WHITE = "var(--paper-0)";
/** Text on yellow accent fills */
export const ON_ACCENT = "var(--ink-900)";
/** Secondary / muted text */
export const MUTED = "var(--ink-400)";
/** Dark chrome surface (header/footer in light theme) */
export const PINE = "var(--ink-900)";
/** Muted text on dark chrome */
export const CREAM_MUTED = "color-mix(in srgb, var(--paper-0) 70%, transparent)";
/** Subtle border */
export const BORDER = "var(--line)";
/** Dashed divider inside cards */
export const DASHED_DIVIDER = "1px dashed var(--line)";

/* ------------------------------ Radii & shadows ---------------------------- */

export const radii = {
  sm: "var(--radius-sm)",
  md: "var(--radius-md)",
  lg: "var(--radius-lg)",
  xl: "var(--radius-lg)",
  pill: "var(--radius-pill)",
} as const;

export const cardRadius = radii.lg;
export const softShadow = "var(--shadow-card)";

/* --------------------------------- Layout ---------------------------------- */

export const CONTENT_MAX_WIDTH = 1200;

export const contentContainerSx = {
  maxWidth: CONTENT_MAX_WIDTH,
  px: { xs: 2.5, md: 4 },
} as const;

/* ------------------------------- Sx presets -------------------------------- */

export const primaryButtonSx = {
  bgcolor: YELLOW,
  color: ON_ACCENT,
  border: "1px solid var(--yellow-600)",
  borderRadius: radii.md,
  px: 4,
  py: 1.5,
  fontWeight: 700,
  fontSize: 15,
  textTransform: "none" as const,
  boxShadow: "none",
  gap: 1,
  "& .MuiButton-startIcon, & .MuiButton-endIcon": {
    m: 0,
    marginInline: 0,
  },
  "&:hover": { bgcolor: "var(--yellow-600)", boxShadow: "none" },
};

export const sectionHeadingDotSx = {
  width: 8,
  height: 8,
  borderRadius: "50%",
  bgcolor: YELLOW,
  flexShrink: 0,
};

export const yellowUnderlineSx = {
  display: "inline-block",
  borderBottom: `2px solid ${YELLOW}`,
  pb: 0.5,
};

/* ----------------------------- Category tags ------------------------------- */

export type CategoryTagColors = { bg: string; fg: string };

export const categoryTagPalette: CategoryTagColors[] = [
  { bg: "var(--yellow-100)", fg: "var(--ink-700)" },
  { bg: YELLOW, fg: ON_ACCENT },
  { bg: "var(--yellow-400)", fg: "var(--ink-900)" },
  { bg: "var(--paper-100)", fg: "var(--yellow-700)" },
];

export function getCategoryTagColors(seed: number): CategoryTagColors {
  return categoryTagPalette[Math.abs(seed) % categoryTagPalette.length];
}
