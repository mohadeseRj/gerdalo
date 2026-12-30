"use client";

import { Box, Button, Stack, Typography } from "@mui/material";
import { useTranslations } from "next-intl";
import Section from "@/components/website/ds/Section";
import { Link } from "@/i18n/routing";
import { buildSignInUrl } from "@/lib/redirects";
import { useAuth } from "@/contexts/AuthContext";
import { mediaUrl, type HomeContent } from "@/lib/site-content";

export default function DesignerInvitation({ content, hideForDesigner = false }: {
  content?: Partial<HomeContent["invitation"]>;
  /** The directory does not invite someone who already is a designer (F-430). */
  hideForDesigner?: boolean;
}) {
  const t = useTranslations("common.website.home.invitation");
  const { user, loading } = useAuth();
  const form = "/designer-request/?form=1";
  if (hideForDesigner && user?.can_sell) return null;
  return (
    <Section sx={{ py: { xs: 3, md: 5 } }}>
      <Stack sx={{ p: { xs: 3, md: 5 }, flexDirection: { xs: "column", md: "row" }, alignItems: { xs: "flex-start", md: "center" },
        justifyContent: "space-between", gap: 2, bgcolor: "var(--yellow-100)", color: "var(--ink-900)", borderRadius: "var(--radius-lg)" }}>
        {content?.image && <Box component="img" src={mediaUrl(content.image)} alt="" loading="lazy"
          sx={{ width: { xs: "100%", md: 160 }, height: 120, objectFit: "cover", borderRadius: "var(--radius-md)" }} />}
        <Box sx={{ flex: 1 }}>
          <Typography component="h2" variant="h5" fontWeight={800} mb={1}>{content?.title ?? t("title")}</Typography>
          <Typography>{content?.description ?? t("description")}</Typography>
        </Box>
        <Button component={Link} prefetch={false} disabled={loading} href={user?.can_sell ? "/studio/" : user ? form : buildSignInUrl(form)} variant="dark" sx={{ flexShrink: 0, minHeight: 44 }}>{content?.cta ?? t("cta")}</Button>
      </Stack>
    </Section>
  );
}
