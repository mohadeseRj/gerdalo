'use client';

import type { ReactNode } from 'react';
import { Button } from '@mui/material';
import { Link } from '@/i18n/routing';

/** A button that is a link, usable from a server page (which cannot hand `Link` to MUI itself). */
export default function LinkButton({ href, children }: { href: string; children: ReactNode }) {
  return <Button component={Link} href={href} variant="contained">{children}</Button>;
}
