'use client';

import type { ReactNode } from 'react';
import { Button, useTheme } from '@mui/material';
import ArrowBack from '@mui/icons-material/ArrowBack';
import ArrowForward from '@mui/icons-material/ArrowForward';
import { Link } from '@/i18n/routing';

/** A button that is a link, usable from a server page (which cannot hand `Link` to MUI itself). */
export default function LinkButton({ href, children }: { href: string; children: ReactNode }) {
  const Arrow = useTheme().direction === "rtl" ? ArrowBack : ArrowForward;
  return <Button component={Link} href={href} variant="outlined" size="small" endIcon={<Arrow />}
    sx={{ "--btn-bg": "transparent" }}>
    {children}
  </Button>;
}
