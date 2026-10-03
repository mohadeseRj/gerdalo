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

export const shimmer = keyframes`
  0%, 100% { opacity: 0.5; transform: scale(1); }
  50%       { opacity: 0.8; transform: scale(1.05); }
`;

export const heroTagPulse = keyframes`
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.5; transform: scale(0.8); }
`;

/** Returns sx for scroll-triggered animation; respects reduced motion. */
export function animate(visible: boolean, reduced: boolean, delay = 0) {
  if (reduced) return { opacity: 1 };
  if (!visible) return { opacity: 0 };
  return { animation: `${fadeUp} 0.65s cubic-bezier(0.22, 1, 0.36, 1) ${delay}ms both` };
}
