"use client";

import { keyframes } from "@mui/system";

export const fadeUp = keyframes`
  from { opacity: 0; transform: translateY(32px); }
  to   { opacity: 1; transform: translateY(0); }
`;

export const fadeIn = keyframes`
  from { opacity: 0; }
  to   { opacity: 1; }
`;

export const floatY = keyframes`
  0%, 100% { transform: translateY(0px); }
  50%       { transform: translateY(-10px); }
`;

export const floatSubtle = keyframes`
  0%, 100% { transform: translateY(0); }
  50%       { transform: translateY(-5px); }
`;

export const ctaWiggle = keyframes`
  0%, 82%, 100% { transform: rotate(0deg) translateY(0); }
  86% { transform: rotate(-2.2deg) translateY(-1px); }
  90% { transform: rotate(2deg) translateY(0); }
  94% { transform: rotate(-1.4deg) translateY(-0.5px); }
  97% { transform: rotate(0.8deg) translateY(0); }
`;

export const shimmer = keyframes`
  0%, 100% { opacity: 0.5; transform: scale(1); }
  50%       { opacity: 0.8; transform: scale(1.05); }
`;

export const heroTagPulse = keyframes`
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.5; transform: scale(0.8); }
`;

export const resultPop = keyframes`
  0% { opacity: 0; transform: scale(0.78); }
  55% { opacity: 1; transform: scale(1.08); }
  100% { opacity: 1; transform: scale(1); }
`;

export const printSettle = keyframes`
  0% { opacity: 0; transform: scale(0.35) rotate(-8deg); }
  55% { opacity: 1; transform: scale(1.14) rotate(3deg); }
  100% { opacity: 1; transform: scale(1) rotate(0deg); }
`;

export const sparkCelebrate = keyframes`
  0% { opacity: 0; transform: scale(0.4) rotate(-20deg); }
  35% { opacity: 1; transform: scale(1.35) rotate(12deg); }
  100% { opacity: 0.9; transform: scale(1) rotate(0deg); }
`;

export const resultGlow = keyframes`
  0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--yellow-500) 0%, transparent); }
  40% { box-shadow: 0 0 0 6px color-mix(in srgb, var(--yellow-500) 28%, transparent); }
  100% { box-shadow: 0 8px 24px color-mix(in srgb, var(--ink-900) 8%, transparent); }
`;

export const cardSwap = keyframes`
  0% { opacity: 0; transform: translateY(14px) scale(0.97); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
`;

export const thumbGuidePulse = keyframes`
  0%, 100% {
    border-color: color-mix(in srgb, var(--yellow-500) 22%, var(--line));
    box-shadow:
      inset 0 0 0 0 color-mix(in srgb, var(--yellow-500) 0%, transparent),
      0 0 0 0 color-mix(in srgb, var(--yellow-500) 0%, transparent);
    transform: scale(1);
  }
  18% {
    border-color: var(--yellow-500);
    box-shadow:
      inset 0 0 0 1px color-mix(in srgb, var(--yellow-500) 50%, transparent),
      0 0 6px 0 color-mix(in srgb, var(--yellow-500) 32%, transparent);
    transform: scale(1.04);
  }
  32% {
    border-color: color-mix(in srgb, var(--yellow-500) 50%, var(--line));
    box-shadow:
      inset 0 0 0 0 color-mix(in srgb, var(--yellow-500) 0%, transparent),
      0 0 2px 0 color-mix(in srgb, var(--yellow-500) 12%, transparent);
    transform: scale(1.01);
  }
  48% {
    border-color: var(--yellow-500);
    box-shadow:
      inset 0 0 0 1px color-mix(in srgb, var(--yellow-500) 55%, transparent),
      0 0 7px 1px color-mix(in srgb, var(--yellow-500) 36%, transparent);
    transform: scale(1.05);
  }
  70%, 100% {
    border-color: color-mix(in srgb, var(--yellow-500) 22%, var(--line));
    box-shadow:
      inset 0 0 0 0 color-mix(in srgb, var(--yellow-500) 0%, transparent),
      0 0 0 0 color-mix(in srgb, var(--yellow-500) 0%, transparent);
    transform: scale(1);
  }
`;

/** Returns sx for scroll-triggered animation; respects reduced motion. */
export function animate(visible: boolean, reduced: boolean, delay = 0) {
  if (reduced) return { opacity: 1 };
  if (!visible) return { opacity: 0 };
  return { animation: `${fadeUp} 0.65s cubic-bezier(0.22, 1, 0.36, 1) ${delay}ms both` };
}
