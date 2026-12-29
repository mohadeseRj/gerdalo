"use client";

import { useState } from "react";
import { Avatar, Box, Button, Chip, IconButton, Paper, Snackbar, Stack, Tooltip, Typography } from "@mui/material";
import PersonOutlineIcon from "@mui/icons-material/PersonOutline";
import ShareOutlinedIcon from "@mui/icons-material/ShareOutlined";
import { useTranslations } from "next-intl";
import { Expandable } from "@/components/website/products/productParts";
import { useAuth } from "@/contexts/AuthContext";
import { Link } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import type { PublicDesigner } from "@/services/designerDirectoryService";

/** Who the designer is (F-437): nothing about their real name, contact or sales. */
export default function DesignerHeader({ profile, totals }: Pick<PublicDesigner, "profile" | "totals">) {
  const t = useTranslations("common.publicDesigner");
  const fields = useTranslations("common.seller");
  const { user } = useAuth();
  const [message, setMessage] = useState<string>();

  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) await navigator.share({ title: profile.name, url });
      else { await navigator.clipboard.writeText(url); setMessage(t("copied")); }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) setMessage(t("copyFailed"));
    }
  }

  return (
    <Paper component="header" sx={{ p: { xs: 2, sm: 4 }, borderRadius: "var(--radius-lg)", bgcolor: "var(--paper-0)", color: "var(--ink-900)", border: "1px solid var(--line)" }}>
      <Stack spacing={2} direction={{ xs: "column", sm: "row" }} alignItems="flex-start">
        <Avatar alt={profile.name} src={profile.avatar?.url ?? undefined}
          sx={{ width: 96, height: 96, bgcolor: "var(--paper-100)", color: "var(--ink-600)" }}><PersonOutlineIcon fontSize="large" /></Avatar>
        <Stack spacing={1.5} alignItems="flex-start" sx={{ minWidth: 0, flex: 1, width: "100%", overflowWrap: "anywhere" }}>
          <Stack direction="row" alignItems="center" gap={1} sx={{ width: "100%" }}>
            <Typography component="h1" variant="h4" fontWeight={800} sx={{ flex: 1, minWidth: 0 }}>{profile.name}</Typography>
            <Tooltip title={t("share")}>
              <IconButton aria-label={t("share")} onClick={share} sx={{ border: "1px solid var(--line)" }}><ShareOutlinedIcon fontSize="small" /></IconButton>
            </Tooltip>
          </Stack>
          {profile.specialties.length > 0 && <Stack component="ul" aria-label={t("fields")} direction="row" flexWrap="wrap" gap={1}
            sx={{ listStyle: "none", p: 0, m: 0 }}>
            {profile.specialties.map(key => <li key={key}>
              <Chip label={fields(key)} component={Link} clickable href={`${PageUrls.Website.Designers}?specialty=${key}`} />
            </li>)}
          </Stack>}
          <Typography variant="body2" fontWeight={700}>
            {t("productsCount", { count: totals.products })} · {t("designsCount", { count: totals.designs })}
          </Typography>
          {profile.description && <Box sx={{ width: "100%" }}>
            <Expandable more={t("more")} less={t("less")}>
              <Box dir="auto" className="rich-editor-prose" dangerouslySetInnerHTML={{ __html: profile.description }} />
            </Expandable>
          </Box>}
          {profile.links.length > 0 && <Stack component="ul" aria-label={t("links")} direction="row" flexWrap="wrap" gap={1}
            sx={{ listStyle: "none", p: 0, m: 0 }}>
            {profile.links.map(link => <li key={link}>
              <Button href={link} target="_blank" rel="noopener noreferrer nofollow" variant="outlined" size="small" dir="ltr"
                sx={{ textTransform: "none" }}>{link.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</Button>
            </li>)}
          </Stack>}
          {user?.id === profile.id && <Button variant="contained" href="/studio/settings/">{t("edit")}</Button>}
        </Stack>
      </Stack>
      <Snackbar open={!!message} autoHideDuration={4000} onClose={() => setMessage(undefined)} message={message} />
    </Paper>
  );
}
