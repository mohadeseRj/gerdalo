"use client";

import { useEffect, useState, type ReactNode } from "react";
import KeyboardArrowDownRoundedIcon from "@mui/icons-material/KeyboardArrowDownRounded";
import KeyboardArrowLeftRoundedIcon from "@mui/icons-material/KeyboardArrowLeftRounded";
import KeyboardArrowRightRoundedIcon from "@mui/icons-material/KeyboardArrowRightRounded";
import KeyboardArrowUpRoundedIcon from "@mui/icons-material/KeyboardArrowUpRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import { Section } from "@/components/website/ds";
import {
  cardSwap,
  fadeIn,
  printSettle,
  resultGlow,
  resultPop,
  shimmer,
  sparkCelebrate,
  thumbGuidePulse,
} from "@/components/website/homepage/animations";
import { useReducedMotion } from "@/components/website/homepage/useReducedMotion";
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

const DESIGN_IDS = ["peony", "marble", "sticker", "butterfly"] as const;
const PRODUCT_IDS = ["mug", "tshirt", "phone", "tote", "sweatshirt"] as const;

const DESIGN_IMAGES: Record<(typeof DESIGN_IDS)[number], string> = {
  peony: "/images/homepage/Blush Peony and Rose Bouquet.webp",
  marble: "/images/homepage/Cracked Gold Marble Bust Collage.webp",
  sticker: "/images/homepage/Good Things Ahead Sticker.webp",
  butterfly: "/images/homepage/Symmetrical Monarch Butterfly Sticker.webp",
};

const PRODUCT_IMAGES: Record<(typeof PRODUCT_IDS)[number], string> = {
  phone: "/images/homepage/Minimalist White Smartphone Case Mockup.webp",
  tote: "/images/homepage/White Canvas Tote Bag Mockup.webp",
  mug: "/images/homepage/Glossy White Ceramic Coffee Mug.webp",
  tshirt: "/images/homepage/White crew-neck T-shirt on transparent background.webp",
  sweatshirt: "/images/homepage/White Crewneck Sweatshirt Mockup.webp",
};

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
  return (
    <Box
      aria-hidden
      sx={{
        position: "relative",
        width: size,
        height: size,
      }}>
      <Image
        src={DESIGN_IMAGES[id]}
        alt=""
        fill
        sizes={`${size}px`}
        style={{ objectFit: "contain" }}
      />
    </Box>
  );
}

function ProductShell({ id, size = 150 }: { id: ProductId; size?: number }) {
  return (
    <Box
      aria-hidden
      sx={{
        position: "relative",
        width: size,
        height: size,
      }}>
      <Image
        src={PRODUCT_IMAGES[id]}
        alt=""
        fill
        sizes={`${size}px`}
        style={{ objectFit: "contain" }}
      />
    </Box>
  );
}

function ProductArt({
  id,
  designId,
  withPrint = false,
  size = 150,
  animate = false,
}: {
  id: ProductId;
  designId?: DesignId;
  withPrint?: boolean;
  size?: number;
  animate?: boolean;
}) {
  const printOffset: Record<ProductId, { top: string; left: string; size: number }> = {
    tshirt: { top: "50%", left: "50%", size: Math.round(size * 0.42) },
    mug: { top: "48%", left: "37%", size: Math.round(size * 0.38) },
    phone: { top: "52%", left: "50%", size: Math.round(size * 0.36) },
    tote: { top: "68%", left: "50%", size: Math.round(size * 0.4) },
    sweatshirt: { top: "44%", left: "50%", size: Math.round(size * 0.4) },
  };

  return (
    <Box
      dir="ltr"
      sx={{
        position: "relative",
        width: size,
        height: size,
        ...(animate
          ? {
              animation: `${resultPop} 0.7s cubic-bezier(0.22, 1, 0.36, 1) both`,
              "@media (prefers-reduced-motion: reduce)": { animation: "none" },
            }
          : null),
      }}>
      <ProductShell id={id} size={size} />
      {withPrint && designId ? (
        <Box
          dir="ltr"
          style={{
            position: "absolute",
            top: printOffset[id].top,
            left: printOffset[id].left,
            transform: "translate(-50%, -50%)",
          }}
          sx={{ pointerEvents: "none" }}>
          <Box
            sx={{
              display: "grid",
              placeItems: "center",
              ...(animate
                ? {
                    animation: `${printSettle} 0.85s cubic-bezier(0.22, 1, 0.36, 1) 0.12s both`,
                    "@media (prefers-reduced-motion: reduce)": { animation: "none" },
                  }
                : null),
            }}>
            <DesignArt id={designId} size={printOffset[id].size} />
          </Box>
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
        display: { xs: "none", xmd: "flex" },
        alignItems: "center",
        justifyContent: "center",
        alignSelf: "center",
        color: MUTED,
        fontWeight: 300,
        fontSize: { xmd: 42, xl: 48 },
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
        display: { xs: "flex", xmd: "none" },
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

const THUMB_SIZE = 48;
const THUMB_GAP = 6;
const THUMB_VISIBLE = 4;
const THUMB_GUIDE_COUNT = 4;
const THUMB_GUIDE_SLOT_MS = 2400;
const THUMB_STRIP_SPAN =
  THUMB_VISIBLE * THUMB_SIZE + (THUMB_VISIBLE - 1) * THUMB_GAP;

function ThumbStrip<T extends string>({
  ids,
  active,
  onSelect,
  renderThumb,
  labelPrev,
  labelNext,
  guideEnabled = false,
  onInteract,
}: {
  ids: readonly T[];
  active: T;
  onSelect: (id: T) => void;
  renderThumb: (id: T) => ReactNode;
  labelPrev: string;
  labelNext: string;
  guideEnabled?: boolean;
  onInteract?: () => void;
}) {
  const theme = useTheme();
  const isRtl = theme.direction === "rtl";
  const index = ids.indexOf(active);
  const maxStart = Math.max(0, ids.length - THUMB_VISIBLE);
  const [windowStart, setWindowStart] = useState(0);
  const guideCount = Math.min(THUMB_GUIDE_COUNT, ids.length);
  const [guideIndex, setGuideIndex] = useState(0);

  useEffect(() => {
    setWindowStart((prev) => {
      if (ids.length <= THUMB_VISIBLE) return 0;
      if (index < 0) return Math.min(prev, maxStart);
      if (index < prev) return index;
      if (index >= prev + THUMB_VISIBLE) return index - THUMB_VISIBLE + 1;
      return Math.min(prev, maxStart);
    });
  }, [index, ids.length, maxStart]);

  useEffect(() => {
    if (!guideEnabled || guideCount <= 0) return;
    setGuideIndex(0);
    const id = window.setInterval(() => {
      setGuideIndex((prev) => (prev + 1) % guideCount);
    }, THUMB_GUIDE_SLOT_MS);
    return () => window.clearInterval(id);
  }, [guideEnabled, guideCount]);

  const visibleIds = ids.slice(windowStart, windowStart + THUMB_VISIBLE);

  const dismissGuide = () => {
    onInteract?.();
  };

  const selectThumb = (id: T) => {
    dismissGuide();
    onSelect(id);
  };

  const step = (delta: number) => {
    dismissGuide();
    if (ids.length === 0) return;
    if (ids.length <= THUMB_VISIBLE) {
      const next = (index + delta + ids.length) % ids.length;
      onSelect(ids[next]);
      return;
    }
    const nextStart = Math.min(Math.max(0, windowStart + delta), maxStart);
    if (nextStart === windowStart) return;
    setWindowStart(nextStart);
    const visible = ids.slice(nextStart, nextStart + THUMB_VISIBLE);
    if (!visible.includes(active)) {
      onSelect(delta > 0 ? visible[0] : visible[visible.length - 1]);
    }
  };

  const canStepPrev = ids.length > THUMB_VISIBLE ? windowStart > 0 : ids.length > 1;
  const canStepNext =
    ids.length > THUMB_VISIBLE ? windowStart < maxStart : ids.length > 1;

  const arrowBtnSx = {
    width: 28,
    height: 28,
    color: MUTED,
    border: `1px solid ${BORDER}`,
    borderRadius: radii.sm,
    flexShrink: 0,
    "&:hover": { bgcolor: "var(--paper-100)", color: INK },
    "&.Mui-disabled": { opacity: 0.35 },
  };

  const PrevIconMobile = isRtl ? KeyboardArrowRightRoundedIcon : KeyboardArrowLeftRoundedIcon;
  const NextIconMobile = isRtl ? KeyboardArrowLeftRoundedIcon : KeyboardArrowRightRoundedIcon;

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: { xs: "row", md: "column" },
        alignItems: "center",
        gap: 0.75,
        flexShrink: 0,
        width: { xs: "100%", md: "auto" },
        minWidth: 0,
      }}>
      <IconButton
        size="small"
        aria-label={labelPrev}
        onClick={() => step(-1)}
        disabled={!canStepPrev}
        sx={arrowBtnSx}>
        <KeyboardArrowUpRoundedIcon sx={{ fontSize: 18, display: { xs: "none", md: "block" } }} />
        <PrevIconMobile sx={{ fontSize: 18, display: { xs: "block", md: "none" } }} />
      </IconButton>

      <Box
        sx={{
          display: "flex",
          flexDirection: { xs: "row", md: "column" },
          gap: `${THUMB_GAP}px`,
          flex: { xs: "0 0 auto", md: "none" },
          width: { xs: THUMB_STRIP_SPAN, md: THUMB_SIZE },
          height: { xs: THUMB_SIZE, md: THUMB_STRIP_SPAN },
          overflow: "visible",
        }}>
        {visibleIds.map((id, visibleOffset) => {
          const selected = id === active;
          const absoluteIndex = windowStart + visibleOffset;
          const isGuided =
            guideEnabled && absoluteIndex < guideCount && absoluteIndex === guideIndex;
          return (
            <Box
              key={id}
              component="button"
              type="button"
              aria-pressed={selected}
              onClick={() => selectThumb(id)}
              sx={{
                width: THUMB_SIZE,
                height: THUMB_SIZE,
                p: 0,
                m: 0,
                flexShrink: 0,
                borderRadius: radii.sm,
                border: `1px solid ${isGuided ? "var(--yellow-500)" : BORDER}`,
                bgcolor: selected ? "var(--yellow-100)" : WHITE,
                cursor: "pointer",
                display: "grid",
                placeItems: "center",
                boxShadow: "none",
                position: "relative",
                zIndex: isGuided ? 2 : 1,
                transition: isGuided
                  ? "none"
                  : "border-color 160ms ease, background-color 160ms ease",
                ...(isGuided
                  ? {
                      animation: `${thumbGuidePulse} 2.4s cubic-bezier(0.45, 0, 0.4, 1) infinite`,
                      "@media (prefers-reduced-motion: reduce)": { animation: "none" },
                    }
                  : null),
                "&:hover": {
                  borderColor: isGuided ? "var(--yellow-500)" : "var(--ink-400)",
                },
              }}>
              {renderThumb(id)}
            </Box>
          );
        })}
      </Box>

      <IconButton
        size="small"
        aria-label={labelNext}
        onClick={() => step(1)}
        disabled={!canStepNext}
        sx={arrowBtnSx}>
        <KeyboardArrowDownRoundedIcon sx={{ fontSize: 18, display: { xs: "none", md: "block" } }} />
        <NextIconMobile sx={{ fontSize: 18, display: { xs: "block", md: "none" } }} />
      </IconButton>
    </Box>
  );
}

function ComboCard({
  children,
  highlighted = false,
  mobileVisible = true,
  dir = "ltr",
  animateIn = false,
  glow = false,
  bgcolor,
}: {
  children: ReactNode;
  highlighted?: boolean;
  mobileVisible?: boolean;
  dir?: "ltr" | "rtl";
  animateIn?: boolean;
  glow?: boolean;
  bgcolor?: string;
}) {
  const animations = [
    animateIn ? `${cardSwap} 0.45s cubic-bezier(0.22, 1, 0.36, 1) both` : null,
    glow ? `${resultGlow} 0.9s ease both` : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <Box
      dir={dir}
      sx={{
        flex: "1 1 0",
        minWidth: 0,
        display: {
          xs: mobileVisible ? "flex" : "none",
          xmd: "flex",
        },
        flexDirection: "column",
        border: highlighted ? "1.5px solid var(--yellow-500)" : `1px solid ${BORDER}`,
        borderRadius: radii.lg,
        boxShadow: softShadow,
        bgcolor,
        p: { xs: 2, xmd: 2.25 },
        minHeight: { xs: 340, md: 370, xmd: 380 },
        ...(animations
          ? {
              animation: animations,
              "@media (prefers-reduced-motion: reduce)": { animation: "none" },
            }
          : null),
      }}>
      {children}
    </Box>
  );
}

function ResultDecor({ celebrate = false }: { celebrate?: boolean }) {
  const celebrateSx = celebrate
    ? {
        animation: `${sparkCelebrate} 0.7s cubic-bezier(0.22, 1, 0.36, 1) both`,
        "@media (prefers-reduced-motion: reduce)": { animation: "none" },
      }
    : null;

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
          ...celebrateSx,
          ...(celebrate ? { animationDelay: "0.05s" } : null),
        }}
      />
      <Box
        component="svg"
        width={28}
        height={18}
        viewBox="0 0 28 18"
        sx={{
          position: "absolute",
          top: 18,
          insetInlineEnd: 16,
          color: YELLOW,
          ...celebrateSx,
          ...(celebrate ? { animationDelay: "0.15s" } : null),
        }}>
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
          ...celebrateSx,
          ...(celebrate ? { animationDelay: "0.22s" } : null),
        }}
      />
      <Box
        sx={{
          position: "absolute",
          top: 28,
          insetInlineStart: 28,
          ...celebrateSx,
          ...(celebrate ? { animationDelay: "0.1s" } : null),
        }}>
        <SparkIcon size={14} />
      </Box>
      <Box
        sx={{
          position: "absolute",
          bottom: 16,
          insetInlineStart: 20,
          ...celebrateSx,
          ...(celebrate ? { animationDelay: "0.28s" } : null),
        }}>
        <SparkIcon size={12} />
      </Box>
    </Box>
  );
}

const pickerBodySx = {
  flex: 1,
  display: "flex",
  flexDirection: { xs: "column", md: "row" },
  alignItems: "center",
  gap: { xs: 2, md: 1.5 },
  minHeight: 0,
  width: "100%",
  pb: { xs: 1, md: 0 },
} as const;

const pickerPreviewSx = {
  flex: { xs: "0 0 auto", md: 1 },
  display: "grid",
  placeItems: "center",
  minHeight: { xs: 90, xmd: 210 },
  width: "100%",
} as const;

const cardMetaSx = {
  mt: { xs: 2.5, md: 2 },
  pt: { xs: 2, md: 1.75 },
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
  const reducedMotion = useReducedMotion();
  const [designId, setDesignId] = useState<DesignId>("peony");
  const [productId, setProductId] = useState<ProductId>("tshirt");
  const [wizardStep, setWizardStep] = useState<WizardStep>(1);
  const [resultReveal, setResultReveal] = useState(0);
  const [stepEnter, setStepEnter] = useState(0);
  const [designGuideActive, setDesignGuideActive] = useState(true);
  const [productGuideActive, setProductGuideActive] = useState(true);

  const goToStep = (next: WizardStep) => {
    setWizardStep(next);
    setStepEnter((n) => n + 1);
    if (next === 3 && !reducedMotion) {
      setResultReveal((n) => n + 1);
    }
  };

  useEffect(() => {
    if (reducedMotion) return;
    setResultReveal((n) => n + 1);
  }, [productId, designId, reducedMotion]);

  const backButton = wizardStep > 1 ? (
    <Button
      type="button"
      onClick={() => goToStep((wizardStep - 1) as WizardStep)}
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
      onClick={() => goToStep((wizardStep + 1) as WizardStep)}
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
      }}>
      <Section>
        <Box
          sx={{
            mb: { xs: 3.5, xmd: 4.5 },
            animation: `${fadeIn} 0.7s ease both`,
            "@media (prefers-reduced-motion: reduce)": { animation: "none" },
          }}>
            <Typography
              sx={{
                color: MUTED,
                fontWeight: 500,
                fontSize: { xs: 12.5, xmd: 13.5 },
              }}>
              {t("eyebrow")}
            </Typography>
            <Typography
              component="h2"
              sx={{
                my: "6px !important",
                color: INK,
                fontWeight: 800,
                fontSize: { xs: 22, md: 26, xmd: 30 },
              }}>
              {t("title")}
            </Typography>
          <Typography
            sx={{
              color: "var(--ink-700)",
              fontSize: { xs: 13, xmd: 13.5 },
              lineHeight: 1.85,
            }}>
            {t("guide")}
          </Typography>
        </Box>

        <WizardSteps active={wizardStep} />

        <Box
          dir="rtl"
          sx={{
            display: "flex",
            flexDirection: { xs: "column", xmd: "row" },
            alignItems: "stretch",
            gap: { xs: 2, xmd: 1.25 },
          }}>
          <ComboCard
            key={`result-${resultReveal}`}
            highlighted
            bgcolor={WHITE}
            mobileVisible={wizardStep === 3}
            dir={isRtl ? "rtl" : "ltr"}
            animateIn={wizardStep === 3 && !reducedMotion}
            glow={!reducedMotion && resultReveal > 0}>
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
                minHeight: { xs: 170, xmd: 200 },
              }}>
              <ResultDecor celebrate={!reducedMotion && resultReveal > 0} />
              <ProductArt
                id={productId}
                designId={designId}
                withPrint
                size={150}
                animate={!reducedMotion && resultReveal > 0}
              />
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
                ...(resultReveal > 0 && !reducedMotion
                  ? {
                      animation: `${fadeIn} 0.5s ease 0.35s both`,
                      "@media (prefers-reduced-motion: reduce)": { animation: "none" },
                    }
                  : null),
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

          <ComboCard
            key={wizardStep === 2 ? `product-${stepEnter}` : "product"}
            mobileVisible={wizardStep === 2}
            dir={isRtl ? "rtl" : "ltr"}
            animateIn={wizardStep === 2 && !reducedMotion}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2 }}>
              <StepBadge n={2} />
              <Typography sx={{ m: 0, fontWeight: 700, fontSize: 14.5, color: INK }}>
                {t("productStep")}
              </Typography>
            </Box>

            <Box sx={pickerBodySx}>
              <Box
                sx={{
                  ...pickerPreviewSx,
                  animation: `${fadeIn} 0.35s ease both`,
                  "@media (prefers-reduced-motion: reduce)": { animation: "none" },
                }}
                key={productId}>
                <ProductArt id={productId} size={150} />
              </Box>
              <ThumbStrip
                ids={PRODUCT_IDS}
                active={productId}
                onSelect={setProductId}
                labelPrev={t("prevProduct")}
                labelNext={t("nextProduct")}
                guideEnabled={productGuideActive && !reducedMotion}
                onInteract={() => setProductGuideActive(false)}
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

          <ComboCard
            key={wizardStep === 1 ? `design-${stepEnter}` : "design"}
            mobileVisible={wizardStep === 1}
            dir={isRtl ? "rtl" : "ltr"}
            animateIn={wizardStep === 1 && !reducedMotion}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2 }}>
              <StepBadge n={1} />
              <Typography sx={{ m: 0, fontWeight: 700, fontSize: 14.5, color: INK }}>
                {t("designStep")}
              </Typography>
            </Box>

            <Box sx={pickerBodySx}>
              <Box
                sx={{
                  ...pickerPreviewSx,
                  animation: `${fadeIn} 0.35s ease both`,
                  "@media (prefers-reduced-motion: reduce)": { animation: "none" },
                }}
                key={designId}>
                <DesignArt id={designId} size={148} />
              </Box>
              <ThumbStrip
                ids={DESIGN_IDS}
                active={designId}
                onSelect={setDesignId}
                labelPrev={t("prevDesign")}
                labelNext={t("nextDesign")}
                guideEnabled={designGuideActive && !reducedMotion}
                onInteract={() => setDesignGuideActive(false)}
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
            display: { xs: "flex", xmd: "none" },
            gap: 1.25,
            mt: 2.5,
          }}>
          {backButton}
          {continueButton}
        </Box>
      </Section>
    </Box>
  );
}
