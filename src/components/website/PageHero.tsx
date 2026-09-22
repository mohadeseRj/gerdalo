"use client";

import React, { useEffect, useState } from "react";
import { keyframes } from "@mui/system";
import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import { FullWidthLayout } from "./layout";
import { useInView } from "@/hooks/useInView";
import { INK, MUTED, WHITE, YELLOW, yellowUnderlineSx } from "@/components/website/GerdaloUI";

const fadeUp = keyframes`
  from { opacity: 0; transform: translateY(28px); }
  to   { opacity: 1; transform: translateY(0); }
`;

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const h = () => setReduced(mq.matches);
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, []);
  return reduced;
}

function animate(visible: boolean, reduced: boolean, delay = 0) {
  if (!visible) return { opacity: 0 };
  if (reduced) return { opacity: 1 };
  return { animation: `${fadeUp} 0.7s cubic-bezier(0.22, 1, 0.36, 1) ${delay}ms both` };
}

export interface PageHeroProps {
  label: string;
  labelIcon?: React.ReactNode;
  title: React.ReactNode;
  subtitle: string;
  variant?: "left" | "center";
  containerMaxWidth?: "sm" | "md" | "lg";
  pt?: object | number;
  pb?: object | number;
  mb?: object | number;
  children?: React.ReactNode;
}

export default function PageHero({
  label,
  labelIcon,
  title,
  subtitle,
  variant = "center",
  containerMaxWidth,
  pt = { xs: 8, md: 10 },
  pb = { xs: 6, md: 8 },
  mb = 0,
  children,
}: PageHeroProps) {
  const reduced = useReducedMotion();
  const inView = useInView(0.15, true);

  const maxWidth = containerMaxWidth ?? "lg";
  const isCenter = variant === "center";

  return (
    <FullWidthLayout sx={{ position: "relative", overflow: "hidden", bgcolor: WHITE }}>
      <Box
        aria-hidden
        sx={{
          position: "absolute",
          insetInlineEnd: "-8%",
          bottom: "-18%",
          width: { xs: 200, md: 360 },
          height: { xs: 200, md: 360 },
          borderRadius: "50%",
          bgcolor: "rgba(8,61,61,0.06)",
          filter: "blur(20px)",
        }}
      />
      <Box
        aria-hidden
        sx={{
          position: "absolute",
          top: { xs: -60, md: -80 },
          insetInlineStart: { xs: -40, md: -60 },
          width: { xs: 180, md: 280 },
          height: { xs: 180, md: 280 },
          borderRadius: "50%",
          bgcolor: "rgba(242,201,76,0.12)",
          filter: "blur(24px)",
        }}
      />

      <Container maxWidth={maxWidth} disableGutters={false} sx={{ position: "relative", zIndex: 2 }}>
        <Box ref={inView.ref} sx={{ pt, pb, mb, px: { xs: 2, sm: 3, md: 4 }, ...(isCenter && { textAlign: "center" }) }}>
          <Box
            sx={{
              display: "inline-flex",
              alignItems: "center",
              gap: 1,
              mb: 2.5,
              ...animate(inView.inView, reduced, 0),
            }}>
            <Typography
              component="span"
              sx={{
                ...yellowUnderlineSx,
                color: INK,
                fontSize: 14,
                fontWeight: 700,
              }}>
              {label}
            </Typography>
            {labelIcon}
          </Box>

          <Typography
            variant="h1"
            component="h1"
            sx={{
              fontFamily: "var(--fontFamily)",
              fontSize: isCenter ? { xs: 32, sm: 40, md: 48 } : { xs: 28, sm: 36, md: 42 },
              fontWeight: 800,
              lineHeight: 1.2,
              color: INK,
              mb: 2,
              ...(isCenter && { mx: "auto", maxWidth: { sm: "85%", md: "70%" } }),
              ...animate(inView.inView, reduced, 90),
            }}>
            {title}
          </Typography>

          {!isCenter && (
            <Box
              aria-hidden
              sx={{
                width: 48,
                height: 3,
                borderRadius: 2,
                bgcolor: YELLOW,
                mb: 2,
                ...animate(inView.inView, reduced, 130),
              }}
            />
          )}

          <Typography
            variant="body1"
            sx={{
              color: MUTED,
              fontSize: { xs: 15, md: 16 },
              lineHeight: 1.8,
              maxWidth: 560,
              ...(isCenter && { mx: "auto" }),
              ...animate(inView.inView, reduced, 170),
            }}>
            {subtitle}
          </Typography>

          {children && <Box sx={{ mt: 3.5, ...animate(inView.inView, reduced, 250) }}>{children}</Box>}
        </Box>
      </Container>
    </FullWidthLayout>
  );
}
