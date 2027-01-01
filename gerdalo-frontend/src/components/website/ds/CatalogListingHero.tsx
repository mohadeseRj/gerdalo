import type { ReactNode } from "react";
import Image, { type StaticImageData } from "next/image";
import Box from "@mui/material/Box";
import Breadcrumbs from "@mui/material/Breadcrumbs";
import Typography from "@mui/material/Typography";
import Section from "./Section";
import { Link } from "@/i18n/routing";

export default function CatalogListingHero({
  breadcrumb,
  home,
  current,
  title,
  subtitle,
  meta,
  image,
}: {
  breadcrumb: string;
  home: string;
  current: string;
  title: string;
  subtitle?: string;
  image?: StaticImageData;
  /** A line between the title and the sentence, such as a count. */
  meta?: ReactNode;
}) {
  return (
    <Box
      sx={{
        background: image ? "transparent" : "radial-gradient(ellipse at top, var(--yellow-100), var(--paper-0))",
        py: image ? { xs: 3, md: 1.5 } : { xs: 3, md: 6 },
      }}>
      <Section
        sx={
          image
            ? {
                display: "grid",
                gridTemplateColumns: { xs: "minmax(0, 1.2fr) minmax(0, 1fr)", md: "1fr 1fr" },
                alignItems: "center",
              }
            : undefined
        }>
        <Box sx={image ? { textAlign: "start", pb: { md: 8 } } : undefined}>
          <Breadcrumbs aria-label={breadcrumb} sx={{ mb: image ? { xs: 1, sm: 2, md: 4 } : 3 }}>
            <Link href="/" prefetch={false}>
              {home}
            </Link>
            <Typography color="text.primary" aria-current="page">
              {current}
            </Typography>
          </Breadcrumbs>
          <Typography
            component="h1"
            sx={{ fontSize: { xs: image ? "clamp(1.25rem, 6vw, 2rem)" : "2rem", md: image ? "3.5rem" : "3rem" }, fontWeight: 800, mb: 1.5 }}>
            {title}
          </Typography>
          {meta}
          {subtitle && (
            <Typography
              color="text.secondary"
              sx={{ maxWidth: "60ch", fontSize: { xs: image ? "clamp(0.875rem, 3.5vw, 1rem)" : "1rem", md: image ? "1.375rem" : "1.125rem" } }}>
              {subtitle}
            </Typography>
          )}
        </Box>
        {image && (
          <Box
            sx={{
              width: "100%",
              justifySelf: "center",
              position: "relative",
              insetInlineStart: { md: "min(10%, 3vw)", lg: "10%" },
            }}>
            <Image
              src={image}
              alt=""
              priority
              sizes="(max-width: 899px) 45vw, 568px"
              style={{ width: "100%", height: "auto", objectFit: "contain", display: "block" }}
            />
          </Box>
        )}
      </Section>
    </Box>
  );
}
