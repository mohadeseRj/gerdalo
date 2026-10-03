"use client";

import { useState, type ReactNode } from "react";
import KeyboardArrowDownRoundedIcon from "@mui/icons-material/KeyboardArrowDownRounded";
import KeyboardArrowLeftRoundedIcon from "@mui/icons-material/KeyboardArrowLeftRounded";
import KeyboardArrowRightRoundedIcon from "@mui/icons-material/KeyboardArrowRightRounded";
import KeyboardArrowUpRoundedIcon from "@mui/icons-material/KeyboardArrowUpRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import { Section } from "@/components/website/ds";
import { fadeIn, shimmer } from "@/components/website/homepage/animations";
import {
  BORDER,
  INK,
  MUTED,
  radii,
  softShadow,
  WHITE,
  YELLOW,
} from "@/components/website/GerdaloUI";

type WizardStep = 1 | 2 | 3;

const DESIGN_IDS = ["flower", "butterfly", "cat", "checker"] as const;
const PRODUCT_IDS = ["mug", "tshirt", "phone", "tote"] as const;

type DesignId = (typeof DESIGN_IDS)[number];
type ProductId = (typeof PRODUCT_IDS)[number];

function SparkIcon({ size = 16 }: { size?: number }) {
  return (
    <Box
      aria-hidden
      component="svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      sx={{
        color: YELLOW,
        flexShrink: 0,
        animation: `${shimmer} 2.8s ease-in-out infinite`,
        "@media (prefers-reduced-motion: reduce)": { animation: "none" },
      }}>
      <path
        d="M12 2v20M2 12h20M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </Box>
  );
}

function DesignArt({ id, size = 140 }: { id: DesignId; size?: number }) {
  if (id === "flower") {
    return (
      <Box component="svg" width={size} height={size} viewBox="0 0 120 120" aria-hidden>
        <circle cx="60" cy="60" r="14" fill="var(--yellow-500)" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
          <ellipse
            key={deg}
            cx="60"
            cy="34"
            rx="12"
            ry="20"
            fill="var(--yellow-400)"
            transform={`rotate(${deg} 60 60)`}
            opacity="0.95"
          />
        ))}
        <circle cx="60" cy="60" r="8" fill="var(--ink-900)" opacity="0.15" />
      </Box>
    );
  }

  if (id === "cat") {
    return (
      <Box component="svg" width={size} height={size} viewBox="0 0 120 120" aria-hidden>
        <path
          d="M30 78c0-22 13-40 30-40s30 18 30 40v8H30v-8Z"
          fill="var(--ink-900)"
        />
        <path d="M38 40 28 18l22 14Z" fill="var(--ink-900)" />
        <path d="M82 40 92 18 70 32Z" fill="var(--ink-900)" />
        <circle cx="48" cy="62" r="4" fill="var(--paper-0)" />
        <circle cx="72" cy="62" r="4" fill="var(--paper-0)" />
        <path d="M56 74h8l-4 6Z" fill="var(--yellow-500)" />
      </Box>
    );
  }

  if (id === "checker") {
    return (
      <Box component="svg" width={size} height={size} viewBox="0 0 120 120" aria-hidden>
        {[0, 1, 2, 3].map((row) =>
          [0, 1, 2, 3].map((col) => {
            const on = (row + col) % 2 === 0;
            return (
              <rect
                key={`${row}-${col}`}
                x={18 + col * 21}
                y={18 + row * 21}
                width="21"
                height="21"
                rx="3"
                fill={on ? "var(--yellow-500)" : "var(--ink-900)"}
              />
            );
          }),
        )}
      </Box>
    );
  }

  return (
    <Box component="svg" width={size} height={size} viewBox="0 0 120 120" aria-hidden>
      <path
        d="M60 52c-4-18-18-28-28-28-8 0-12 8-10 18 3 14 18 28 38 36 20-8 35-22 38-36 2-10-2-18-10-18-10 0-24 10-28 28Z"
        fill="var(--yellow-500)"
      />
      <path
        d="M42 48c6 4 12 14 18 22M78 48c-6 4-12 14-18 22"
        stroke="var(--yellow-700)"
        strokeWidth="2"
        fill="none"
        strokeLinecap="round"
        opacity="0.55"
      />
      <ellipse cx="60" cy="70" rx="5" ry="16" fill="var(--yellow-600)" />
      <circle cx="60" cy="52" r="4" fill="var(--ink-900)" opacity="0.18" />
      <path
        d="M54 88c4 6 8 6 12 0"
        stroke="var(--yellow-700)"
        strokeWidth="2.5"
        fill="none"
        strokeLinecap="round"
      />
    </Box>
  );
}

function ProductShell({ id, size = 150 }: { id: ProductId; size?: number }) {
  if (id === "mug") {
    return (
      <Box component="svg" width={size} height={size} viewBox="0 0 120 120" aria-hidden>
        <rect x="28" y="34" width="52" height="58" rx="10" fill="var(--paper-0)" stroke="var(--line)" strokeWidth="2" />
        <path
          d="M80 48h10c6 0 10 5 10 12s-4 12-10 12H80"
          fill="none"
          stroke="var(--line)"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </Box>
    );
  }

  if (id === "phone") {
    return (
      <Box component="svg" width={size} height={size} viewBox="0 0 120 120" aria-hidden>
        <rect x="38" y="22" width="44" height="76" rx="10" fill="var(--paper-0)" stroke="var(--line)" strokeWidth="2.5" />
        <rect x="44" y="30" width="32" height="52" rx="4" fill="var(--paper-100)" />
        <circle cx="60" cy="90" r="3" fill="var(--line)" />
      </Box>
    );
  }

  if (id === "tote") {
    return (
      <Box component="svg" width={size} height={size} viewBox="0 0 120 120" aria-hidden>
        <path
          d="M30 48h60l-6 48H36L30 48Z"
          fill="var(--paper-0)"
          stroke="var(--line)"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d="M44 48V36c0-8 6-14 16-14s16 6 16 14v12"
          fill="none"
          stroke="var(--ink-400)"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </Box>
    );
  }

  return (
    <Box component="svg" width={size} height={size} viewBox="0 0 120 120" aria-hidden>
      <path
        d="M40 34 30 48v48c0 4 3 7 7 7h46c4 0 7-3 7-7V48L80 34H40Z"
        fill="var(--paper-0)"
        stroke="var(--line)"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path d="M40 34c4-10 10-14 20-14s16 4 20 14" fill="none" stroke="var(--line)" strokeWidth="2.5" />
      <path d="M30 48h60" stroke="var(--line)" strokeWidth="2" />
    </Box>
  );
}

function ProductArt({
  id,
  designId,
  withPrint = false,
  size = 150,
}: {
  id: ProductId;
  designId?: DesignId;
  withPrint?: boolean;
  size?: number;
}) {
  const printOffset: Record<ProductId, { top: string; size: number }> = {
    tshirt: { top: "42%", size: Math.round(size * 0.28) },
    mug: { top: "46%", size: Math.round(size * 0.24) },
    phone: { top: "40%", size: Math.round(size * 0.22) },
    tote: { top: "52%", size: Math.round(size * 0.24) },
  };

  return (
    <Box sx={{ position: "relative", width: size, height: size }}>
      <ProductShell id={id} size={size} />
      {withPrint && designId ? (
        <Box
          sx={{
            position: "absolute",
            top: printOffset[id].top,
            left: "50%",
            transform: "translate(-50%, -50%)",
            display: "grid",
            placeItems: "center",
            pointerEvents: "none",
          }}>
          <DesignArt id={designId} size={printOffset[id].size} />
        </Box>
      ) : null}
    </Box>
  );
}

function StepBadge({ n }: { n: number }) {
  return (
    <Box
      aria-hidden
      sx={{
        width: 26,
        height: 26,
        borderRadius: radii.pill,
        bgcolor: YELLOW,
        color: INK,
        display: "grid",
        placeItems: "center",
        fontWeight: 800,
        fontSize: 13,
        flexShrink: 0,
        border: "1px solid var(--yellow-600)",
      }}>
      {n}
    </Box>
  );
}

function Operator({ children }: { children: string }) {
  return (
    <Typography
      aria-hidden
      component="span"
      sx={{
        display: { xs: "none", lg: "flex" },
        alignItems: "center",
        justifyContent: "center",
        alignSelf: "center",
        color: MUTED,
        fontWeight: 300,
        fontSize: { lg: 42, xl: 48 },
        lineHeight: 1,
        px: 0.5,
        userSelect: "none",
        flexShrink: 0,
      }}>
      {children}
    </Typography>
  );
}

function WizardSteps({ active }: { active: WizardStep }) {
  const theme = useTheme();
  const isRtl = theme.direction === "rtl";
  const steps: WizardStep[] = [1, 2, 3];

  return (
    <Box
      aria-hidden
      sx={{
        display: { xs: "flex", lg: "none" },
        alignItems: "center",
        justifyContent: "center",
        gap: 1,
        mb: 2.5,
      }}>
      {steps.map((n, i) => {
        const isActive = n === active;
        const isDone = n < active;
        return (
          <Box key={n} sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <Box
              sx={{
                width: 28,
                height: 28,
                borderRadius: radii.pill,
                display: "grid",
                placeItems: "center",
                fontWeight: 800,
                fontSize: 13,
                bgcolor: isActive || isDone ? YELLOW : WHITE,
                color: INK,
                border: isActive || isDone ? "1px solid var(--yellow-600)" : `1px solid ${BORDER}`,
              }}>
              {n}
            </Box>
            {i < steps.length - 1 ? (
              <Typography sx={{ m: 0, color: MUTED, fontSize: 14, lineHeight: 1 }}>
                {isRtl ? "←" : "→"}
              </Typography>
            ) : null}
          </Box>
        );
      })}
    </Box>
  );
}

function ThumbStrip<T extends string>({
  ids,
  active,
  onSelect,
  renderThumb,
  labelPrev,
  labelNext,
}: {
  ids: readonly T[];
  active: T;
  onSelect: (id: T) => void;
  renderThumb: (id: T) => ReactNode;
  labelPrev: string;
  labelNext: string;
}) {
  const theme = useTheme();
  const isRtl = theme.direction === "rtl";
  const index = ids.indexOf(active);
  const step = (delta: number) => {
    const next = (index + delta + ids.length) % ids.length;
    onSelect(ids[next]);
  };

  const arrowBtnSx = {
    width: 28,
    height: 28,
    color: MUTED,
    border: `1px solid ${BORDER}`,
    borderRadius: radii.sm,
    flexShrink: 0,
    "&:hover": { bgcolor: "var(--paper-100)", color: INK },
  };

  const PrevIconMobile = isRtl ? KeyboardArrowRightRoundedIcon : KeyboardArrowLeftRoundedIcon;
  const NextIconMobile = isRtl ? KeyboardArrowLeftRoundedIcon : KeyboardArrowRightRoundedIcon;

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: { xs: "row", lg: "column" },
        alignItems: "center",
        gap: 0.75,
        flexShrink: 0,
        width: { xs: "100%", lg: "auto" },
        minWidth: 0,
      }}>
      <IconButton size="small" aria-label={labelPrev} onClick={() => step(-1)} sx={arrowBtnSx}>
        <KeyboardArrowUpRoundedIcon sx={{ fontSize: 18, display: { xs: "none", lg: "block" } }} />
        <PrevIconMobile sx={{ fontSize: 18, display: { xs: "block", lg: "none" } }} />
      </IconButton>

      <Box
        sx={{
          display: "flex",
          flexDirection: { xs: "row", lg: "column" },
          gap: 0.75,
          flex: { xs: 1, lg: "none" },
          minWidth: 0,
          overflowX: { xs: "auto", lg: "visible" },
          WebkitOverflowScrolling: "touch",
          scrollbarWidth: "none",
          "&::-webkit-scrollbar": { display: "none" },
        }}>
        {ids.map((id) => {
          const selected = id === active;
          return (
            <Box
              key={id}
              component="button"
              type="button"
              aria-pressed={selected}
              onClick={() => onSelect(id)}
              sx={{
                width: 48,
                height: 48,
                p: 0,
                m: 0,
                flexShrink: 0,
                borderRadius: radii.sm,
                border: selected ? "2px solid var(--yellow-500)" : `1px solid ${BORDER}`,
                bgcolor: WHITE,
                cursor: "pointer",
                display: "grid",
                placeItems: "center",
                boxShadow: selected ? softShadow : "none",
                transition: "border-color 160ms ease, box-shadow 160ms ease",
                "&:hover": { borderColor: selected ? "var(--yellow-500)" : "var(--ink-400)" },
              }}>
              {renderThumb(id)}
            </Box>
          );
        })}
      </Box>

      <IconButton size="small" aria-label={labelNext} onClick={() => step(1)} sx={arrowBtnSx}>
        <KeyboardArrowDownRoundedIcon sx={{ fontSize: 18, display: { xs: "none", lg: "block" } }} />
        <NextIconMobile sx={{ fontSize: 18, display: { xs: "block", lg: "none" } }} />
      </IconButton>
    </Box>
  );
}

function ComboCard({
  children,
  highlighted = false,
  mobileVisible = true,
  dir = "ltr",
}: {
  children: ReactNode;
  highlighted?: boolean;
  mobileVisible?: boolean;
  dir?: "ltr" | "rtl";
}) {
  return (
    <Box
      dir={dir}
      sx={{
        flex: "1 1 0",
        minWidth: 0,
        display: {
          xs: mobileVisible ? "flex" : "none",
          lg: "flex",
        },
        flexDirection: "column",
        bgcolor: WHITE,
        border: highlighted ? "1.5px solid var(--yellow-500)" : `1px solid ${BORDER}`,
        borderRadius: radii.lg,
        boxShadow: softShadow,
        p: { xs: 2, md: 2.25 },
        minHeight: { xs: 340, md: 380 },
      }}>
      {children}
    </Box>
  );
}

function ResultDecor() {
  return (
    <Box aria-hidden sx={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      <Box
        sx={{
          position: "absolute",
          top: 8,
          insetInlineStart: 18,
          width: 10,
          height: 10,
          bgcolor: YELLOW,
          clipPath:
            "polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)",
        }}
      />
      <Box
        component="svg"
        width={28}
        height={18}
        viewBox="0 0 28 18"
        sx={{ position: "absolute", top: 18, insetInlineEnd: 16, color: YELLOW }}>
        <path
          d="M2 12c4-8 8-8 12 0s8 8 12 0"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </Box>
      <Box
        sx={{
          position: "absolute",
          bottom: 10,
          insetInlineEnd: 22,
          width: 8,
          height: 8,
          borderRadius: "1px",
          bgcolor: YELLOW,
          transform: "rotate(20deg)",
        }}
      />
      <Box sx={{ position: "absolute", top: 28, insetInlineStart: 28 }}>
        <SparkIcon size={14} />
      </Box>
      <Box sx={{ position: "absolute", bottom: 16, insetInlineStart: 20 }}>
        <SparkIcon size={12} />
      </Box>
    </Box>
  );
}

const pickerBodySx = {
  flex: 1,
  display: "flex",
  flexDirection: { xs: "column", lg: "row" },
  alignItems: "center",
  gap: { xs: 2, lg: 1.5 },
  minHeight: 0,
  width: "100%",
  pb: { xs: 1, lg: 0 },
} as const;

const pickerPreviewSx = {
  flex: { xs: "0 0 auto", lg: 1 },
  display: "grid",
  placeItems: "center",
  minHeight: { xs: 90, md: 210 },
  width: "100%",
} as const;

const cardMetaSx = {
  mt: { xs: 2.5, lg: 2 },
  pt: { xs: 2, lg: 1.75 },
  borderTop: `1px solid ${BORDER}`,
  display: "flex",
  alignItems: "baseline",
  justifyContent: "space-between",
  gap: 1,
  flexShrink: 0,
} as const;

export default function StudioComboSection() {
  const t = useTranslations("common.website.home.studio");
  const theme = useTheme();
  const isRtl = theme.direction === "rtl";
  const [designId, setDesignId] = useState<DesignId>("butterfly");
  const [productId, setProductId] = useState<ProductId>("tshirt");
  const [wizardStep, setWizardStep] = useState<WizardStep>(1);

  const backButton = wizardStep > 1 ? (
    <Button
      type="button"
      onClick={() => setWizardStep((s) => (s === 1 ? 1 : ((s - 1) as WizardStep)))}
      sx={{
        flex: 1,
        minHeight: 46,
        borderRadius: radii.md,
        border: `1px solid ${BORDER}`,
        color: INK,
        bgcolor: "transparent",
        fontWeight: 700,
        fontSize: 14,
        textTransform: "none",
        boxShadow: "none",
        "&:hover": { bgcolor: "var(--paper-100)", boxShadow: "none" },
      }}>
      {t("back")}
    </Button>
  ) : null;

  const continueButton = wizardStep < 3 ? (
    <Button
      type="button"
      onClick={() => setWizardStep((s) => (s === 3 ? 3 : ((s + 1) as WizardStep)))}
      sx={{
        flex: 1,
        minHeight: 46,
        borderRadius: radii.md,
        bgcolor: INK,
        color: WHITE,
        fontWeight: 700,
        fontSize: 14,
        textTransform: "none",
        boxShadow: "none",
        "&:hover": { bgcolor: "var(--ink-700)", boxShadow: "none" },
      }}>
      {t("continue")}
    </Button>
  ) : null;

  return (
    <Box
      component="section"
      sx={{
        py: { xs: 5, md: 7 },
      }}>
      <Section>
        <Box
          sx={{
            display: "flex",
            flexDirection: { xs: "column", md: "row" },
            alignItems: { xs: "stretch", md: "flex-end" },
            justifyContent: "space-between",
            gap: { xs: 2, md: 4 },
            mb: { xs: 3.5, md: 4.5 },
            animation: `${fadeIn} 0.7s ease both`,
            "@media (prefers-reduced-motion: reduce)": { animation: "none" },
          }}>
          <Box sx={{ maxWidth: 520 }}>
            <Typography
              component="p"
              sx={{
                m: 0,
                mb: 1,
                color: MUTED,
                fontWeight: 500,
                fontSize: { xs: 12.5, md: 13.5 },
              }}>
              {t("eyebrow")}
            </Typography>
            <Typography
              component="h2"
              sx={{
                m: 0,
                color: INK,
                fontWeight: 800,
                fontSize: { xs: 22, sm: 26, md: 30 },
                lineHeight: 1.35,
                letterSpacing: "-0.02em",
              }}>
              {t("title")}
            </Typography>
          </Box>
          <Typography
            sx={{
              m: 0,
              maxWidth: 280,
              color: "var(--ink-700)",
              fontSize: { xs: 13, md: 13.5 },
              lineHeight: 1.85,
              textAlign: { md: "start" },
              ms: { md: "auto" },
            }}>
            {t("guide")}
          </Typography>
        </Box>

        <WizardSteps active={wizardStep} />

        <Box
          dir="rtl"
          sx={{
            display: "flex",
            flexDirection: { xs: "column", lg: "row" },
            alignItems: { xs: "stretch", lg: "stretch" },
            gap: { xs: 2, lg: 1.25 },
          }}>
          <ComboCard highlighted mobileVisible={wizardStep === 3} dir={isRtl ? "rtl" : "ltr"}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2 }}>
              <StepBadge n={3} />
              <Typography sx={{ m: 0, fontWeight: 700, fontSize: 14.5, color: INK }}>
                {t("resultStep")}
              </Typography>
            </Box>

            <Box
              sx={{
                position: "relative",
                flex: 1,
                display: "grid",
                placeItems: "center",
                minHeight: { xs: 170, md: 200 },
              }}>
              <ResultDecor />
              <ProductArt id={productId} designId={designId} withPrint size={150} />
            </Box>

            <Typography
              sx={{
                m: 0,
                mt: 1.5,
                mb: 2,
                textAlign: "center",
                color: "var(--ink-700)",
                fontSize: 13,
                lineHeight: 1.7,
                fontWeight: 500,
              }}>
              {t("resultCaption", { product: t(`products.${productId}`) })}
            </Typography>

            <Button
              component={Link}
              href={PageUrls.Website.Products}
              fullWidth
              sx={{
                mt: "auto",
                bgcolor: INK,
                color: WHITE,
                borderRadius: radii.md,
                minHeight: 46,
                fontWeight: 700,
                fontSize: 14,
                textTransform: "none",
                boxShadow: "none",
                "&:hover": { bgcolor: "var(--ink-700)", boxShadow: "none" },
              }}>
              {t("saveCta")}
            </Button>
          </ComboCard>

          <Operator>=</Operator>

          <ComboCard mobileVisible={wizardStep === 2} dir={isRtl ? "rtl" : "ltr"}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2 }}>
              <StepBadge n={2} />
              <Typography sx={{ m: 0, fontWeight: 700, fontSize: 14.5, color: INK }}>
                {t("productStep")}
              </Typography>
            </Box>

            <Box sx={pickerBodySx}>
              <Box sx={pickerPreviewSx}>
                <ProductArt id={productId} size={150} />
              </Box>
              <ThumbStrip
                ids={PRODUCT_IDS}
                active={productId}
                onSelect={setProductId}
                labelPrev={t("prevProduct")}
                labelNext={t("nextProduct")}
                renderThumb={(id) => <ProductArt id={id} size={36} />}
              />
            </Box>

            <Box sx={cardMetaSx}>
              <Typography sx={{ m: 0, color: MUTED, fontSize: 12.5, fontWeight: 500 }}>
                {t("yourCanvas")}
              </Typography>
              <Typography sx={{ m: 0, color: INK, fontSize: 13.5, fontWeight: 700 }}>
                {t(`products.${productId}`)}
              </Typography>
            </Box>
          </ComboCard>

          <Operator>+</Operator>

          <ComboCard mobileVisible={wizardStep === 1} dir={isRtl ? "rtl" : "ltr"}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2 }}>
              <StepBadge n={1} />
              <Typography sx={{ m: 0, fontWeight: 700, fontSize: 14.5, color: INK }}>
                {t("designStep")}
              </Typography>
            </Box>

            <Box sx={pickerBodySx}>
              <Box sx={pickerPreviewSx}>
                <DesignArt id={designId} size={148} />
              </Box>
              <ThumbStrip
                ids={DESIGN_IDS}
                active={designId}
                onSelect={setDesignId}
                labelPrev={t("prevDesign")}
                labelNext={t("nextDesign")}
                renderThumb={(id) => <DesignArt id={id} size={34} />}
              />
            </Box>

            <Box sx={cardMetaSx}>
              <Typography sx={{ m: 0, color: MUTED, fontSize: 12.5, fontWeight: 500 }}>
                {t("yourDesign")}
              </Typography>
              <Typography sx={{ m: 0, color: INK, fontSize: 13.5, fontWeight: 700 }}>
                {t(`designs.${designId}`)}
              </Typography>
            </Box>
          </ComboCard>
        </Box>

        <Box
          sx={{
            display: { xs: "flex", lg: "none" },
            gap: 1.25,
            mt: 2.5,
          }}>
          {isRtl ? (
            <>
              {continueButton}
              {backButton}
            </>
          ) : (
            <>
              {backButton}
              {continueButton}
            </>
          )}
        </Box>

        <Box
          sx={{
            mt: { xs: 3.5, md: 4.5 },
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 1,
          }}>
          <SparkIcon size={15} />
          <Typography sx={{ m: 0, color: MUTED, fontSize: 13, fontWeight: 500 }}>
            {t("footer")}
          </Typography>
        </Box>
      </Section>
    </Box>
  );
}
