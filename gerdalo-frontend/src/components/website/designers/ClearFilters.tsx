"use client";

import { Button } from "@mui/material";
import { Link } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";

export default function ClearFilters({ href, label }: { href: string; label: string }) {
  return <Button component={Link} href={PageUrls.Website.Designers + href} variant="contained">{label}</Button>;
}
