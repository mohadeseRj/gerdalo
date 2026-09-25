"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Box from "@mui/material/Box";
import Collapse from "@mui/material/Collapse";
import Typography from "@mui/material/Typography";
import AddIcon from "@mui/icons-material/Add";
import RemoveIcon from "@mui/icons-material/Remove";
import { useLocale, useTranslations } from "next-intl";
import { FullWidthLayout } from "@/components/website/layout";
import { Section } from "@/components/website/ds";
import { BORDER, INK, MUTED, WHITE, YELLOW } from "@/components/website/GerdaloUI";
import { formatBlogDate } from "@/lib/blog-utils";

const SECTION_IDS = [
  "information-we-collect",
  "how-we-use",
  "designer-content",
  "buyers",
  "sharing",
  "cookies",
  "security",
  "retention",
  "your-rights",
  "marketing",
  "children",
  "transfers",
  "external-links",
  "changes",
  "contact",
] as const;

type SectionId = (typeof SECTION_IDS)[number];

const TOC_KEYS = [
  "informationWeCollect",
  "howWeUse",
  "designerContent",
  "buyers",
  "sharing",
  "cookies",
  "security",
  "retention",
  "yourRights",
  "marketing",
  "children",
  "transfers",
  "externalLinks",
  "changes",
  "contact",
] as const;

const HEADER_OFFSET = 96;

const bodySx = {
  color: MUTED,
  fontSize: { xs: "0.9375rem", md: "1rem" },
  lineHeight: 1.9,
  mb: 2,
  textAlign: "start",
} as const;

const listSx = {
  m: 0,
  mb: 2.5,
  ps: 2.75,
  color: MUTED,
  fontSize: { xs: "0.9375rem", md: "1rem" },
  lineHeight: 1.9,
  "& li": { mb: 0.85, pl: 0.25 },
  "& li::marker": { color: YELLOW },
} as const;

function SectionTitle({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <Typography
      id={id}
      component="h2"
      sx={{
        scrollMarginTop: HEADER_OFFSET,
        color: INK,
        fontWeight: 700,
        fontSize: { xs: "1.125rem", md: "1.25rem" },
        letterSpacing: "-0.015em",
        lineHeight: 1.4,
        mb: 2,
        mt: { xs: 4.5, md: 5.5 },
        pt: 0.5,
      }}>
      {children}
    </Typography>
  );
}

function SubTitle({ children }: { children: React.ReactNode }) {
  return (
    <Typography
      component="h3"
      sx={{
        color: INK,
        fontWeight: 700,
        fontSize: { xs: "1rem", md: "1.0625rem" },
        lineHeight: 1.45,
        mb: 1.25,
        mt: 3,
      }}>
      {children}
    </Typography>
  );
}

function Paragraph({ children }: { children: React.ReactNode }) {
  return <Typography sx={bodySx}>{children}</Typography>;
}

function BulletList({ items }: { items: string[] }) {
  return (
    <Box component="ul" sx={listSx}>
      {items.map((item) => (
        <Box component="li" key={item}>
          {item}
        </Box>
      ))}
    </Box>
  );
}

function TocLink({
  href,
  label,
  active,
  onNavigate,
}: {
  href: string;
  label: string;
  active: boolean;
  onNavigate?: () => void;
}) {
  return (
    <Box
      component="a"
      href={href}
      onClick={(e: React.MouseEvent<HTMLAnchorElement>) => {
        e.preventDefault();
        const id = href.replace("#", "");
        const el = document.getElementById(id);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "start" });
          window.history.replaceState(null, "", href);
        }
        onNavigate?.();
      }}
      sx={{
        display: "block",
        py: 0.65,
        px: 1.25,
        borderRadius: "var(--radius-sm)",
        fontSize: "0.8125rem",
        fontWeight: active ? 600 : 500,
        lineHeight: 1.55,
        color: active ? INK : MUTED,
        textDecoration: "none",
        borderInlineStart: "2px solid",
        borderColor: active ? YELLOW : "transparent",
        bgcolor: active ? "color-mix(in srgb, var(--yellow-500) 10%, transparent)" : "transparent",
        transition: "color 0.15s ease, background-color 0.15s ease, border-color 0.15s ease",
        "&:hover": {
          color: INK,
          bgcolor: "color-mix(in srgb, var(--yellow-500) 8%, transparent)",
        },
      }}>
      {label}
    </Box>
  );
}

function TocNav({
  activeId,
  onNavigate,
  showTitle = true,
}: {
  activeId: SectionId;
  onNavigate?: () => void;
  showTitle?: boolean;
}) {
  const t = useTranslations("common.website.privacy");

  return (
    <Box component="nav" aria-label={t("tocTitle")}>
      {showTitle && (
        <Typography
          sx={{
            color: INK,
            fontWeight: 700,
            fontSize: "0.8125rem",
            letterSpacing: "0.04em",
            textTransform: "uppercase",
            mb: 1.5,
          }}>
          {t("tocTitle")}
        </Typography>
      )}
      <Box sx={{ display: "flex", flexDirection: "column", gap: 0.15 }}>
        {SECTION_IDS.map((id, index) => (
          <TocLink
            key={id}
            href={`#${id}`}
            label={t(`toc.${TOC_KEYS[index]}`)}
            active={activeId === id}
            onNavigate={onNavigate}
          />
        ))}
      </Box>
    </Box>
  );
}

export default function PrivacyPolicyPageClient() {
  const t = useTranslations("common.website.privacy");
  const locale = useLocale();
  const [activeId, setActiveId] = useState<SectionId>(SECTION_IDS[0]);
  const [mobileTocOpen, setMobileTocOpen] = useState(false);

  const lastUpdated = useMemo(() => {
    const iso = t("lastUpdatedIso");
    const formatted = formatBlogDate(iso, locale) || iso;
    return t("lastUpdated", { date: formatted });
  }, [locale, t]);

  const providedItems = t.raw("sections.informationWeCollect.providedItems") as string[];
  const howWeUseItems = t.raw("sections.howWeUse.items") as string[];
  const sharingItems = t.raw("sections.sharing.items") as string[];
  const rightsItems = t.raw("sections.yourRights.items") as string[];

  useEffect(() => {
    const html = document.documentElement;
    const prev = html.style.scrollBehavior;
    html.style.scrollBehavior = "smooth";
    return () => {
      html.style.scrollBehavior = prev;
    };
  }, []);

  useEffect(() => {
    const elements = SECTION_IDS.map((id) => document.getElementById(id)).filter(
      (el): el is HTMLElement => Boolean(el)
    );
    if (!elements.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target.id) {
          setActiveId(visible[0].target.id as SectionId);
        }
      },
      {
        rootMargin: `-${HEADER_OFFSET}px 0px -55% 0px`,
        threshold: [0, 0.25, 0.5, 1],
      }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const closeMobileToc = useCallback(() => setMobileTocOpen(false), []);

  return (
    <Box
      sx={{
        bgcolor: WHITE,
        overflowX: "clip",
        maxWidth: "100%",
        fontFamily: "var(--fontFamily)",
        "& .MuiTypography-root": { fontFamily: "var(--fontFamily)" },
      }}>
      <FullWidthLayout sx={{ bgcolor: WHITE }}>
        <Section
          component="header"
          sx={{
            pt: { xs: 5, md: 7 },
            pb: { xs: 4, md: 5.5 },
          }}>
          <Box sx={{ maxWidth: 720 }}>
            <Typography
              component="p"
              sx={{
                color: YELLOW,
                fontWeight: 700,
                fontSize: "0.75rem",
                letterSpacing: "0.12em",
                textTransform: "uppercase",
                mb: 1.75,
              }}>
              {t("eyebrow")}
            </Typography>
            <Typography
              component="h1"
              sx={{
                color: INK,
                fontWeight: 800,
                fontSize: { xs: "1.625rem", sm: "1.875rem", md: "2.125rem" },
                letterSpacing: "-0.025em",
                lineHeight: 1.3,
                mb: 2,
              }}>
              {t("title")}
            </Typography>
            <Typography
              sx={{
                color: MUTED,
                fontSize: { xs: "0.9375rem", md: "1.0625rem" },
                lineHeight: 1.9,
                mb: 2.5,
                maxWidth: 640,
              }}>
              {t("description")}
            </Typography>
            <Typography
              sx={{
                color: "var(--ink-400)",
                fontSize: "0.8125rem",
                fontWeight: 500,
              }}>
              {lastUpdated}
            </Typography>
          </Box>
        </Section>
      </FullWidthLayout>

      <FullWidthLayout
        sx={{
          bgcolor: WHITE,
          borderTop: `1px solid ${BORDER}`,
          pb: { xs: 7, md: 10 },
        }}>
        <Section
          component="div"
          sx={{
            pt: { xs: 3, md: 5 },
          }}>
          <Box
            sx={{
              display: { xs: "block", md: "none" },
              mb: 3,
              border: `1px solid ${BORDER}`,
              borderRadius: "var(--radius-md)",
              bgcolor: WHITE,
              overflow: "hidden",
            }}>
            <Box
              component="button"
              type="button"
              aria-expanded={mobileTocOpen}
              aria-controls="privacy-mobile-toc"
              onClick={() => setMobileTocOpen((open) => !open)}
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                width: "100%",
                gap: 1.5,
                px: 2,
                py: 1.5,
                border: 0,
                bgcolor: "transparent",
                cursor: "pointer",
                fontFamily: "inherit",
                color: INK,
              }}>
              <Typography sx={{ fontWeight: 700, fontSize: "0.9375rem" }}>{t("tocTitle")}</Typography>
              {mobileTocOpen ? (
                <RemoveIcon sx={{ fontSize: 20, color: MUTED }} aria-hidden />
              ) : (
                <AddIcon sx={{ fontSize: 20, color: MUTED }} aria-hidden />
              )}
            </Box>
            <Collapse in={mobileTocOpen} id="privacy-mobile-toc">
              <Box sx={{ px: 1, pb: 1.5, pt: 1, borderTop: `1px solid ${BORDER}` }}>
                <TocNav activeId={activeId} onNavigate={closeMobileToc} showTitle={false} />
              </Box>
            </Collapse>
          </Box>

          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", md: "220px minmax(0, 1fr)", lg: "240px minmax(0, 1fr)" },
              gap: { md: 4, lg: 6 },
              alignItems: "start",
            }}>
            <Box
              sx={{
                display: { xs: "none", md: "block" },
                position: "sticky",
                top: HEADER_OFFSET,
                maxHeight: `calc(100vh - ${HEADER_OFFSET + 24}px)`,
                overflowY: "auto",
                overscrollBehavior: "contain",
                pr: 1,
              }}>
              <TocNav activeId={activeId} />
            </Box>

            <Box
              component="article"
              sx={{
                maxWidth: 720,
                minWidth: 0,
                "& > :first-of-type": { mt: 0 },
              }}>
              <SectionTitle id="information-we-collect">
                {t("sections.informationWeCollect.title")}
              </SectionTitle>
              <SubTitle>{t("sections.informationWeCollect.providedTitle")}</SubTitle>
              <Paragraph>{t("sections.informationWeCollect.providedIntro")}</Paragraph>
              <BulletList items={providedItems} />
              <SubTitle>{t("sections.informationWeCollect.technicalTitle")}</SubTitle>
              <Paragraph>{t("sections.informationWeCollect.technicalBody")}</Paragraph>

              <SectionTitle id="how-we-use">{t("sections.howWeUse.title")}</SectionTitle>
              <Paragraph>{t("sections.howWeUse.intro")}</Paragraph>
              <BulletList items={howWeUseItems} />
              <Paragraph>{t("sections.howWeUse.marketingNote")}</Paragraph>

              <SectionTitle id="designer-content">{t("sections.designerContent.title")}</SectionTitle>
              <Paragraph>{t("sections.designerContent.p1")}</Paragraph>
              <Paragraph>{t("sections.designerContent.p2")}</Paragraph>
              <Paragraph>{t("sections.designerContent.p3")}</Paragraph>

              <SectionTitle id="buyers">{t("sections.buyers.title")}</SectionTitle>
              <Paragraph>{t("sections.buyers.p1")}</Paragraph>
              <Paragraph>{t("sections.buyers.p2")}</Paragraph>

              <SectionTitle id="sharing">{t("sections.sharing.title")}</SectionTitle>
              <Paragraph>{t("sections.sharing.p1")}</Paragraph>
              <Paragraph>{t("sections.sharing.p2")}</Paragraph>
              <BulletList items={sharingItems} />
              <Paragraph>{t("sections.sharing.p3")}</Paragraph>
              <Paragraph>{t("sections.sharing.p4")}</Paragraph>

              <SectionTitle id="cookies">{t("sections.cookies.title")}</SectionTitle>
              <Paragraph>{t("sections.cookies.p1")}</Paragraph>
              <Paragraph>{t("sections.cookies.p2")}</Paragraph>
              <Paragraph>{t("sections.cookies.p3")}</Paragraph>

              <SectionTitle id="security">{t("sections.security.title")}</SectionTitle>
              <Paragraph>{t("sections.security.p1")}</Paragraph>
              <Paragraph>{t("sections.security.p2")}</Paragraph>
              <Paragraph>{t("sections.security.p3")}</Paragraph>

              <SectionTitle id="retention">{t("sections.retention.title")}</SectionTitle>
              <Paragraph>{t("sections.retention.p1")}</Paragraph>
              <Paragraph>{t("sections.retention.p2")}</Paragraph>
              <Paragraph>{t("sections.retention.p3")}</Paragraph>

              <SectionTitle id="your-rights">{t("sections.yourRights.title")}</SectionTitle>
              <Paragraph>{t("sections.yourRights.intro")}</Paragraph>
              <BulletList items={rightsItems} />
              <Paragraph>{t("sections.yourRights.p1")}</Paragraph>
              <Paragraph>{t("sections.yourRights.p2")}</Paragraph>

              <SectionTitle id="marketing">{t("sections.marketing.title")}</SectionTitle>
              <Paragraph>{t("sections.marketing.p1")}</Paragraph>
              <Paragraph>{t("sections.marketing.p2")}</Paragraph>
              <Paragraph>{t("sections.marketing.p3")}</Paragraph>

              <SectionTitle id="children">{t("sections.children.title")}</SectionTitle>
              <Paragraph>{t("sections.children.p1")}</Paragraph>
              <Paragraph>{t("sections.children.p2")}</Paragraph>

              <SectionTitle id="transfers">{t("sections.transfers.title")}</SectionTitle>
              <Paragraph>{t("sections.transfers.p1")}</Paragraph>
              <Paragraph>{t("sections.transfers.p2")}</Paragraph>

              <SectionTitle id="external-links">{t("sections.externalLinks.title")}</SectionTitle>
              <Paragraph>{t("sections.externalLinks.p1")}</Paragraph>
              <Paragraph>{t("sections.externalLinks.p2")}</Paragraph>
              <Paragraph>{t("sections.externalLinks.p3")}</Paragraph>

              <SectionTitle id="changes">{t("sections.changes.title")}</SectionTitle>
              <Paragraph>{t("sections.changes.p1")}</Paragraph>
              <Paragraph>{t("sections.changes.p2")}</Paragraph>

              <SectionTitle id="contact">{t("sections.contact.title")}</SectionTitle>
              <Paragraph>{t("sections.contact.intro")}</Paragraph>
              <Box
                sx={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 1.25,
                  mb: 2.5,
                  color: MUTED,
                  fontSize: { xs: "0.9375rem", md: "1rem" },
                  lineHeight: 1.85,
                }}>
                <Typography sx={{ ...bodySx, mb: 0 }}>
                  <Box component="strong" sx={{ color: INK, fontWeight: 700 }}>
                    {t("sections.contact.emailLabel")}:{" "}
                  </Box>
                  <Box
                    component="a"
                    href={`mailto:${t("sections.contact.email")}`}
                    sx={{
                      color: INK,
                      fontWeight: 500,
                      textDecoration: "underline",
                      textUnderlineOffset: "3px",
                      "&:hover": { color: "var(--yellow-700)" },
                    }}>
                    {t("sections.contact.email")}
                  </Box>
                </Typography>
                <Typography sx={{ ...bodySx, mb: 0 }}>
                  <Box component="strong" sx={{ color: INK, fontWeight: 700 }}>
                    {t("sections.contact.phoneLabel")}:{" "}
                  </Box>
                  {t("sections.contact.phone")}
                </Typography>
                <Typography sx={{ ...bodySx, mb: 0 }}>
                  <Box component="strong" sx={{ color: INK, fontWeight: 700 }}>
                    {t("sections.contact.addressLabel")}:{" "}
                  </Box>
                  {t("sections.contact.address")}
                </Typography>
              </Box>
            </Box>
          </Box>
        </Section>
      </FullWidthLayout>
    </Box>
  );
}
