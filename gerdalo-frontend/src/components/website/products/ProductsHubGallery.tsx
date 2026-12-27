"use client";

import type { ReactNode } from "react";
import { Box, Button } from "@mui/material";
import { useTranslations } from "next-intl";
import CatalogListingHero from "@/components/website/ds/CatalogListingHero";
import Section from "@/components/website/ds/Section";
import { Link } from "@/i18n/routing";
import { productsPath } from "@/lib/products-hub";

export function ProductsHubLink({ href, children }: { href: string; children: ReactNode }) {
  return <Button component={Link} prefetch={false} href={href} variant="soft" sx={{ minHeight: 44 }}>{children}</Button>;
}

export default function ProductsHubGallery({ title, children }: { title: string; children: ReactNode }) {
  const catalog = useTranslations("common.products");
  const t = useTranslations("common.productsHub");

  return (
    <Box sx={{ bgcolor: "var(--paper-0)", pb: 6 }}>
      <CatalogListingHero breadcrumb={catalog("breadcrumb")} home={catalog("home")} current={title} title={title} />
      <Section component="div">
        <Box sx={{ mb: 2 }}><ProductsHubLink href={productsPath}>{t("backToHub")}</ProductsHubLink></Box>
        {children}
      </Section>
    </Box>
  );
}
