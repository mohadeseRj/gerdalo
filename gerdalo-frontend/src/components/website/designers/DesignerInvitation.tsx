"use client";

import { Box, Button, Stack, Typography } from "@mui/material";
import { useTranslations } from "next-intl";
import styles from "./Directory.module.css";
import Section from "@/components/website/ds/Section";
import { Link } from "@/i18n/routing";
import { buildSignInUrl } from "@/lib/redirects";
import { useAuth } from "@/contexts/AuthContext";
import { mediaUrl, type HomeContent } from "@/lib/site-content";

export default function DesignerInvitation({ content, hideForDesigner = false, directory = false }: {
  directory?: boolean;
  content?: Partial<HomeContent["invitation"]>;
  /** The directory does not invite someone who already is a designer (F-430). */
  hideForDesigner?: boolean;
}) {
  const t = useTranslations("common.website.home.invitation");
  const listing = useTranslations("common.designerDirectory");
  const { user, loading } = useAuth();
  const form = "/designer-request/?form=1";
  if (hideForDesigner && user?.can_sell) return null;
  const href = user?.can_sell ? "/studio/" : user ? form : buildSignInUrl(form);
  if (directory) {
    return (
      <Stack className={styles.invitation}>
        <Box>
          <Typography component="h2" fontSize={21} fontWeight={900}>{content?.title ?? listing("inviteTitle")}</Typography>
          <Typography variant="body2">{content?.description ?? listing("inviteDescription")}</Typography>
        </Box>
        <Button component={Link} prefetch={false} disabled={loading} href={href} variant="contained"
          className={styles.cta}>{content?.cta ?? listing("inviteAction")}</Button>
      </Stack>
    );
  }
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
        <Button component={Link} prefetch={false} disabled={loading} href={href} variant="dark" sx={{ flexShrink: 0, minHeight: 44 }}>{content?.cta ?? t("cta")}</Button>
      </Stack>
    </Section>
  );
}
