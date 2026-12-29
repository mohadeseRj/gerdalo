"use client";

import { Box, Chip, Tab, Tabs } from "@mui/material";
import { useLocale, useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import { designerQueryString, designerTabs, type DesignerQuery, type DesignerTab } from "@/lib/designer-directory-query";

/** Filled tabs with their counts and the chosen tag; all of it lives in the address (F-438, F-441). */
export default function DesignerTabs({ slug, query, active, counts, tag }: {
  slug: string; query: DesignerQuery; active?: DesignerTab; counts: Record<DesignerTab, number>; tag: string | null;
}) {
  const t = useTranslations("common.publicDesigner");
  const locale = useLocale();
  const router = useRouter();
  const base = PageUrls.Website.Designers + encodeURIComponent(slug) + "/";
  const href = (tab: DesignerTab) => base + designerQueryString({ ...query, tab, tag: tag ?? "", sort: "newest", category: "", page: 1 });
  const number = (value: number) => value.toLocaleString(locale === "fa" ? "fa-IR" : "en-US");
  const shown = designerTabs.filter(tab => counts[tab] > 0);

  return <>
    {tag && <Box>
      <Chip label={t("tag", { tag })}
        onDelete={() => router.push(base + designerQueryString({ ...query, tag: "", page: 1 }), { scroll: false })} />
    </Box>}
    {shown.length > 0 && active && <Box sx={{
      position: "sticky", top: { xs: 56, md: 72 }, zIndex: 3, bgcolor: "var(--paper-0)", borderBottom: "1px solid var(--line)",
      transition: "top 0.22s ease", "html[data-header-hidden] &": { top: 0 },
    }}>
      <Tabs value={active} variant="scrollable" allowScrollButtonsMobile aria-label={t("tabs")}
        sx={{ "& .MuiTab-root.Mui-selected": { color: "var(--ink-900)", fontWeight: 800 } }}>
        {shown.map(tab => <Tab key={tab} value={tab} component={Link} href={href(tab)} scroll={false} prefetch={false}
          id={`designer-tab-${tab}`} aria-controls="designer-works" sx={{ minHeight: 48 }}
          label={`${t(`tabNames.${tab}`)} (${number(counts[tab])})`} />)}
      </Tabs>
    </Box>}
  </>;
}
