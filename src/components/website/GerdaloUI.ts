/**
 * Gerdalo design-system tokens.
 * Single source of truth for colors, radii, shadows, layout constants
 * and shared sx presets used across the public website.
 * Color values are CSS variables so light/dark can switch without rewriting sx.
 */

/* ---------------------------------- Colors --------------------------------- */

/** Warm near-black used for headings and body text */
export const INK = "var(--gerdalo-ink)";
/** Brand green (logo mark, solid tags) */
export const GREEN = "var(--gerdalo-green)";
export const TEAL = GREEN;
export const FOREST = GREEN;
/** Warm amber accent (badges, markers, active states) */
export const YELLOW = "var(--gerdalo-yellow)";
export const ORANGE = YELLOW;
/** Warm cream surface for cards */
export const CREAM = "var(--gerdalo-cream)";
/** Lighter cream used for footer / large soft areas */
export const SOFT = "var(--gerdalo-soft)";
/** Page / elevated surface (white in light, warm charcoal in dark) */
export const WHITE = "var(--gerdalo-page)";
/** Text on green/yellow accent fills */
export const ON_ACCENT = "var(--gerdalo-on-accent)";
/** Warm gray for secondary text */
export const MUTED = "var(--gerdalo-muted)";
/** Deep pine surface for dark blocks (footer) */
export const PINE = "var(--gerdalo-pine)";
/** Muted cream text used on dark surfaces */
export const CREAM_MUTED = "var(--gerdalo-cream-muted)";
/** Subtle warm border color */
export const BORDER = "var(--gerdalo-border)";
/** Dashed divider used inside cream cards */
export const DASHED_DIVIDER = "var(--gerdalo-dashed)";

/* ------------------------------ Radii & shadows ---------------------------- */

export const radii = {
  sm: "8px",
  md: "14px",
  lg: "20px",
  xl: "28px",
  pill: "999px",
} as const;

export const cardRadius = radii.lg;
export const softShadow = "var(--gerdalo-shadow)";

/* --------------------------------- Layout ---------------------------------- */

export const CONTENT_MAX_WIDTH = 1200;

export const contentContainerSx = {
  maxWidth: CONTENT_MAX_WIDTH,
  px: { xs: 2.5, md: 4 },
} as const;

/* ------------------------------- Sx presets -------------------------------- */

export const primaryButtonSx = {
  bgcolor: GREEN,
  color: ON_ACCENT,
  borderRadius: radii.pill,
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
  "&:hover": { bgcolor: "var(--gerdalo-green-hover)", boxShadow: "none" },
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
  { bg: "var(--gerdalo-tag-1-bg)", fg: "var(--gerdalo-tag-1-fg)" },
  { bg: GREEN, fg: ON_ACCENT },
  { bg: YELLOW, fg: "var(--gerdalo-tag-3-fg)" },
  { bg: "var(--gerdalo-tag-4-bg)", fg: GREEN },
];

export function getCategoryTagColors(seed: number): CategoryTagColors {
  return categoryTagPalette[Math.abs(seed) % categoryTagPalette.length];
}
