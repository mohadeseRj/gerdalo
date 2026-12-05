"use client";

import { Avatar, Card, Stack, Typography } from "@mui/material";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import type { DesignerCard } from "@/services/designerDirectoryService";

export default function DirectoryCard({ card }: { card: DesignerCard }) {
  const t = useTranslations("common.designerDirectory");
  return (
    <Card component="li" sx={{
      height: "100%", minWidth: 0, borderRadius: "var(--radius-lg)", border: "1px solid var(--line)",
      boxShadow: "var(--shadow-card)", bgcolor: "var(--paper-0)",
    }}>
      <Stack component={Link} href={PageUrls.Website.Designers + encodeURIComponent(card.slug) + "/"}
        prefetch={false} aria-label={t("profileLink", { name: card.name })} spacing={1.5} sx={{
          p: { xs: 2.5, md: 3 }, height: "100%", color: "inherit", textDecoration: "none",
          "&:focus-visible": { outlineOffset: -4 }, "&:hover h2": { textDecoration: "underline" },
        }}>
        <Avatar src={card.avatar_url ?? undefined} alt={t("avatarAlt", { name: card.name })}
          sx={{ width: 72, height: 72, bgcolor: "var(--paper-100)", color: "text.secondary" }} />
        <Typography component="h2" variant="h6" fontWeight={800} sx={{ overflowWrap: "anywhere" }}>{card.name}</Typography>
        {card.bio_summary && <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>{card.bio_summary}</Typography>}
        <Typography variant="body2" fontWeight={700}>{t("products", { count: card.products_count })}</Typography>
      </Stack>
    </Card>
  );
}
