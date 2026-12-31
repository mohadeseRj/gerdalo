"use client";

import { useState } from "react";
import { Avatar, Box, Card, Stack, Typography } from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import styles from "./Directory.module.css";
import PersonOutlineIcon from "@mui/icons-material/PersonOutline";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import { productImageUrl } from "@/lib/product-format";
import type { DesignerCard } from "@/services/designerDirectoryService";

const api = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api";

function Gallery({ samples }: { samples: DesignerCard["samples"] }) {
  const t = useTranslations("common.designerDirectory");
  const [failed, setFailed] = useState<string[]>([]);
  const images = samples.slice(0, 3)
    .map(sample => productImageUrl(sample, api))
    .filter((image): image is string => Boolean(image && !failed.includes(image)));

  return (
    <Box className={styles.gallery} data-count={images.length}>
      {images.map((image, index) => <Box key={index} component="img" src={image} alt="" loading="lazy"
        onError={() => setFailed(previous => [...previous, image])} />)}
      {!images.length && <Typography variant="body2">{t("noWorks")}</Typography>}
    </Box>
  );
}

export default function DirectoryCard({ card, directory = false }: { card: DesignerCard; directory?: boolean }) {
  const t = useTranslations("common.designerDirectory");
  const fields = useTranslations("common.seller");
  if (directory) {
    return (
      <Card component="li" className={styles.card}>
        <Link className={styles.link} href={PageUrls.Website.Designers + encodeURIComponent(card.slug) + "/"}
          prefetch={false} aria-label={t("profileLink", { name: card.name })}>
          <Gallery samples={card.samples} />
          <Box className={styles.details}>
            <Avatar src={card.avatar_url ?? undefined} alt={t("avatarAlt", { name: card.name })}
              className={styles.avatar}>
              <PersonOutlineIcon />
            </Avatar>
            <Box className={styles.identity}>
              <Typography component="h3" fontWeight={900}>{card.name}</Typography>
              {card.specialties.length > 0 && <Typography variant="body2">
                {card.specialties.map(key => fields(key)).join(" · ")}
              </Typography>}
              <Typography variant="body2">{t("designs", { count: card.designs_count })}</Typography>
            </Box>
            <Box className={styles.action}>
              {t("viewWork")}
              <Box className={styles.arrow}><ArrowBackIcon fontSize="small" /></Box>
            </Box>
          </Box>
        </Link>
      </Card>
    );
  }
  return (
    <Card component="li" sx={{
      height: "100%", minWidth: 0, borderRadius: "var(--radius-lg)", border: "1px solid var(--line)",
      boxShadow: "var(--shadow-card)", bgcolor: "var(--paper-0)",
    }}>
      <Stack component={Link} href={PageUrls.Website.Designers + encodeURIComponent(card.slug) + "/"}
        prefetch={false} aria-label={t("profileLink", { name: card.name })} spacing={1.5} sx={{
          p: 2.5, height: "100%", color: "var(--ink-900)", textDecoration: "none",
          "&:focus-visible": { outlineOffset: -4 }, "&:hover h2": { textDecoration: "underline" },
        }}>
        <Stack direction="row" alignItems="center" gap={1.5}>
          <Avatar src={card.avatar_url ?? undefined} alt={t("avatarAlt", { name: card.name })}
            sx={{ width: 64, height: 64, bgcolor: "var(--paper-100)", color: "var(--ink-600)" }}>
            <PersonOutlineIcon />
          </Avatar>
          <Box sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
            <Typography component="h2" variant="h6" fontWeight={800} sx={{ color: "var(--ink-900)" }}>{card.name}</Typography>
            {card.specialties.length > 0 && <Typography variant="body2" sx={{ color: "var(--ink-600)" }}>
              {card.specialties.map(key => fields(key)).join(" · ")}
            </Typography>}
          </Box>
        </Stack>
        <Typography variant="body2" fontWeight={700}>{t("designs", { count: card.designs_count })}</Typography>
        {/* Three fixed places: a designer with fewer works leaves the rest empty (F-431). */}
        <Box sx={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 1, mt: "auto !important" }}>
          {[0, 1, 2].map(index => {
            const image = productImageUrl(card.samples[index] ?? null, api);
            return <Box key={index} sx={{
              aspectRatio: "1", borderRadius: "var(--radius-sm)", bgcolor: "var(--paper-100)", overflow: "hidden",
            }}>
              {image && <Box component="img" src={image} alt="" loading="lazy"
                sx={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />}
            </Box>;
          })}
        </Box>
      </Stack>
    </Card>
  );
}
