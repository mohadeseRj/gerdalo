import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Avatar, Box, Button, Paper, Stack, Typography } from "@mui/material";
import ProductCard from "@/components/website/products/ProductCard";
import TaxonomyLinks from "@/components/website/products/TaxonomyLinks";
import Section from "@/components/website/ds/Section";
import apiClient, { ApiError } from "@/lib/api-client";
import { getCanonicalPathname } from "@/lib/canonical-path";
import type { PublishedDesigner } from "@/services/designerService";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string }>;
};

const getProfile = cache(async (locale: string, slug: string, page: string) => {
  const query = new URLSearchParams({ locale, page });
  try {
    const { data } = await apiClient<{ data: PublishedDesigner }>(
      `/v1/designers/${encodeURIComponent(slug)}?${query}`, { cache: "no-store", disable401Redirect: true },
    );
    return data;
  } catch (error) {
    if (error instanceof ApiError && [404, 422].includes(error.status)) notFound();
    throw error;
  }
});

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params;
  const locale = await getLocale();
  const page = (await searchParams).page ?? "1";
  const { profile, locales, products } = await getProfile(locale, slug, page);
  const canonical = getCanonicalPathname(locale, ["designers", profile.slug]) + (products.current_page > 1 ? `?page=${products.current_page}` : "");
  return {
    title: profile.name,
    alternates: {
      canonical,
      languages: Object.fromEntries(Object.entries(locales).map(([code, name]) => [code, getCanonicalPathname(code, ["designers", name])])),
    },
    other: { "designer-profile-slugs": JSON.stringify(locales) },
  };
}

export default async function Page({ params, searchParams }: Props) {
  const { slug } = await params;
  const locale = await getLocale();
  const t = await getTranslations("common.publicDesigner");
  const { profile, products, collections } = await getProfile(locale, slug, (await searchParams).page ?? "1");
  const href = (page: number) => getCanonicalPathname(locale, ["designers", encodeURIComponent(profile.slug)]) + `?page=${page}`;
  return (
    <Section>
      <Stack spacing={{ xs: 3, md: 5 }} sx={{ py: { xs: 3, md: 6 } }}>
        <Paper component="header" sx={{ p: { xs: 2, sm: 4 }, borderRadius: "var(--radius-lg)" }}>
          <Stack spacing={2} direction={{ xs: "column", sm: "row" }} alignItems={{ xs: "start", sm: "center" }}>
            <Avatar alt={profile.name} src={profile.avatar?.url ?? undefined} sx={{ width: 96, height: 96 }} />
            <Box>
              <Typography component="h1" variant="h4">{profile.name}</Typography>
              {profile.links?.map(link => <Button key={link} href={link} rel="noopener noreferrer" target="_blank">{link}</Button>)}
              {profile.description && <Box className="rich-editor-prose" sx={{ mt: 1 }} dangerouslySetInnerHTML={{ __html: profile.description }} />}
            </Box>
          </Stack>
        </Paper>
        <TaxonomyLinks designer collections={collections} />
        <Box component="section" aria-labelledby="designer-products">
          <Typography id="designer-products" component="h2" variant="h5" sx={{ mb: 2 }}>{t("products")}</Typography>
          {products.data.length > 0 ? (
            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", lg: "repeat(4, minmax(0, 1fr))" }, gap: 2 }}>
              {products.data.map(product => <ProductCard key={product.id} product={product} />)}
            </Box>
          ) : <Typography>{t("empty")}</Typography>}
          {products.last_page > 1 && <Stack direction="row" gap={2} sx={{ mt: 2 }}>
            {products.current_page > 1 && <Button href={href(products.current_page - 1)}>{t("previous")}</Button>}
            {products.current_page < products.last_page && <Button href={href(products.current_page + 1)}>{t("next")}</Button>}
          </Stack>}
        </Box>
      </Stack>
    </Section>
  );
}
