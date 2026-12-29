"use client";

import { Button } from "@mui/material";
import { Link } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";

/** Opens "Contact us" with the page in the address; the form itself is unchanged (D-17). */
export default function ReportPageLink({ slug, label }: { slug: string; label: string }) {
  return <Button component={Link} prefetch={false} variant="text" sx={{ alignSelf: "flex-start" }}
    href={`${PageUrls.Website.Contact}?designer=${encodeURIComponent(slug)}`}>{label}</Button>;
}
