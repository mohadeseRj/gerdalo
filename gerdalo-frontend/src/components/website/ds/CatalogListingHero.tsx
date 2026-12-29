import type { ReactNode } from "react";
import { Box, Breadcrumbs, Typography } from "@mui/material";
import Section from "./Section";
import { Link } from "@/i18n/routing";

export default function CatalogListingHero({ breadcrumb, home, current, title, subtitle, meta }: {
  breadcrumb: string;
  home: string;
  current: string;
  title: string;
  subtitle?: string;
  /** A line between the title and the sentence, such as a count. */
  meta?: ReactNode;
}) {
  return (
    <Box sx={{ background: "radial-gradient(ellipse at top, var(--yellow-100), var(--paper-0))", py: { xs: 3, md: 6 } }}>
      <Section>
        <Breadcrumbs aria-label={breadcrumb} sx={{ mb: 3 }}>
          <Link href="/" prefetch={false}>{home}</Link>
          <Typography color="text.primary" aria-current="page">{current}</Typography>
        </Breadcrumbs>
        <Typography component="h1" sx={{ fontSize: { xs: "2rem", md: "3rem" }, fontWeight: 800, mb: 1.5 }}>{title}</Typography>
        {meta}
        {subtitle && <Typography color="text.secondary" sx={{ maxWidth: "60ch", fontSize: { xs: "1rem", md: "1.125rem" } }}>
          {subtitle}
        </Typography>}
      </Section>
    </Box>
  );
}
