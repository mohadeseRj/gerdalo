"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Box from "@mui/material/Box";
import Collapse from "@mui/material/Collapse";
import Typography from "@mui/material/Typography";
import AddIcon from "@mui/icons-material/Add";
import RemoveIcon from "@mui/icons-material/Remove";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { FullWidthLayout } from "@/components/website/layout";
import { Section } from "@/components/website/ds";
import { BORDER, INK, MUTED, WHITE, YELLOW } from "@/components/website/GerdaloUI";
import { formatBlogDate } from "@/lib/blog-utils";
import { PageUrls } from "@/lib/pages";

const SECTION_IDS = [
  "definitions",
  "acceptance",
  "use-of-services",
  "user-account",
  "placing-orders",
  "custom-products",
  "payment-prices",
  "cancellation-refunds",
  "production-shipping",
  "designer-provider-responsibility",
  "intellectual-property",
  "prohibited-content",
  "order-content-responsibility",
  "platform-ownership",
  "buyer-designer-relationship",
  "prohibited-use",
  "third-party-services",
  "service-availability",
  "limitation-of-liability",
  "indemnification",
  "suspension-termination",
  "changes-to-terms",
  "privacy",
  "severability",
  "no-waiver",
  "governing-law",
  "contact",
] as const;

type SectionId = (typeof SECTION_IDS)[number];

const TOC_KEYS = [
  "definitions",
  "acceptance",
  "useOfServices",
  "userAccount",
  "placingOrders",
  "customProducts",
  "paymentPrices",
  "cancellationRefunds",
  "productionShipping",
  "designerProviderResponsibility",
  "intellectualProperty",
  "prohibitedContent",
  "orderContentResponsibility",
  "platformOwnership",
  "buyerDesignerRelationship",
  "prohibitedUse",
  "thirdPartyServices",
  "serviceAvailability",
  "limitationOfLiability",
  "indemnification",
  "suspensionTermination",
  "changesToTerms",
  "privacy",
  "severability",
  "noWaiver",
  "governingLaw",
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

const inlineLinkSx = {
  color: INK,
  fontWeight: 600,
  textDecoration: "underline",
  textUnderlineOffset: "3px",
  "&:hover": { color: "var(--yellow-700)" },
  "&:focus-visible": {
    outline: `2px solid ${YELLOW}`,
    outlineOffset: 2,
    borderRadius: 2,
  },
} as const;

type DefinitionItem = { term: string; body: string };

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

function StrongMark({ children }: { children: React.ReactNode }) {
  return (
    <Box component="strong" sx={{ color: INK, fontWeight: 700 }}>
      {children}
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
        "&:focus-visible": {
          outline: `2px solid ${YELLOW}`,
          outlineOffset: 2,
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
  const t = useTranslations("common.website.terms");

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

export default function TermsOfServicePageClient() {
  const t = useTranslations("common.website.terms");
  const locale = useLocale();
  const [activeId, setActiveId] = useState<SectionId>(SECTION_IDS[0]);
  const [mobileTocOpen, setMobileTocOpen] = useState(false);

  const lastUpdated = useMemo(() => {
    const iso = t("lastUpdatedIso");
    const formatted = formatBlogDate(iso, locale) || iso;
    return t("lastUpdated", { date: formatted });
  }, [locale, t]);

  const definitionItems = t.raw("sections.definitions.items") as DefinitionItem[];
  const acceptanceItems = t.raw("sections.acceptance.items") as string[];
  const designerItems = t.raw("sections.designerProviderResponsibility.items") as string[];
  const ipItems = t.raw("sections.intellectualProperty.items") as string[];
  const prohibitedContentItems = t.raw("sections.prohibitedContent.items") as string[];
  const prohibitedUseItems = t.raw("sections.prohibitedUse.items") as string[];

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
      component="main"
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
              aria-controls="terms-mobile-toc"
              aria-label={mobileTocOpen ? t("tocCollapse") : t("tocExpand")}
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
                minHeight: 48,
                "&:focus-visible": {
                  outline: `2px solid ${YELLOW}`,
                  outlineOffset: -2,
                },
              }}>
              <Typography sx={{ fontWeight: 700, fontSize: "0.9375rem" }}>{t("tocTitle")}</Typography>
              {mobileTocOpen ? (
                <RemoveIcon sx={{ fontSize: 20, color: MUTED }} aria-hidden />
              ) : (
                <AddIcon sx={{ fontSize: 20, color: MUTED }} aria-hidden />
              )}
            </Box>
            <Collapse in={mobileTocOpen} id="terms-mobile-toc">
              <Box sx={{ px: 1, pb: 1.5, pt: 1, borderTop: `1px solid ${BORDER}` }}>
                <TocNav activeId={activeId} onNavigate={closeMobileToc} showTitle={false} />
              </Box>
            </Collapse>
          </Box>

          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: {
                xs: "1fr",
                md: "200px minmax(0, 1fr)",
                lg: "240px minmax(0, 1fr)",
              },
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
              <Paragraph>{t("intro.welcome")}</Paragraph>
              <Paragraph>{t("intro.p1")}</Paragraph>
              <Paragraph>{t("intro.p2")}</Paragraph>
              <Paragraph>{t("intro.p3")}</Paragraph>

              <Box
                component="section"
                aria-labelledby="definitions"
                sx={{ borderTop: `1px solid ${BORDER}`, mt: { xs: 4, md: 5 }, pt: 0.5 }}>
                <SectionTitle id="definitions">{t("sections.definitions.title")}</SectionTitle>
                <Paragraph>{t("sections.definitions.intro")}</Paragraph>
                <Box sx={{ display: "flex", flexDirection: "column", gap: 1.75, mb: 2.5 }}>
                  {definitionItems.map((item) => (
                    <Typography key={item.term} sx={{ ...bodySx, mb: 0 }}>
                      <StrongMark>{item.term}</StrongMark> {item.body}
                    </Typography>
                  ))}
                </Box>
              </Box>

              <Box component="section" aria-labelledby="acceptance">
                <SectionTitle id="acceptance">{t("sections.acceptance.title")}</SectionTitle>
                <Paragraph>{t("sections.acceptance.intro")}</Paragraph>
                <BulletList items={acceptanceItems} />
                <Paragraph>{t("sections.acceptance.p1")}</Paragraph>
              </Box>

              <Box component="section" aria-labelledby="use-of-services">
                <SectionTitle id="use-of-services">{t("sections.useOfServices.title")}</SectionTitle>
                <Paragraph>{t("sections.useOfServices.p1")}</Paragraph>
                <Paragraph>{t("sections.useOfServices.p2")}</Paragraph>
                <Paragraph>{t("sections.useOfServices.p3")}</Paragraph>
                <Paragraph>{t("sections.useOfServices.p4")}</Paragraph>
              </Box>

              <Box component="section" aria-labelledby="user-account">
                <SectionTitle id="user-account">{t("sections.userAccount.title")}</SectionTitle>
                <Paragraph>{t("sections.userAccount.p1")}</Paragraph>
                <Paragraph>{t("sections.userAccount.p2")}</Paragraph>
                <Paragraph>{t("sections.userAccount.p3")}</Paragraph>
                <Paragraph>{t("sections.userAccount.p4")}</Paragraph>
              </Box>

              <Box component="section" aria-labelledby="placing-orders">
                <SectionTitle id="placing-orders">{t("sections.placingOrders.title")}</SectionTitle>
                <Paragraph>{t("sections.placingOrders.p1")}</Paragraph>
                <Paragraph>{t("sections.placingOrders.p2")}</Paragraph>
                <Paragraph>{t("sections.placingOrders.p3")}</Paragraph>
                <Paragraph>{t("sections.placingOrders.p4")}</Paragraph>
              </Box>

              <Box component="section" aria-labelledby="custom-products">
                <SectionTitle id="custom-products">{t("sections.customProducts.title")}</SectionTitle>
                <Paragraph>{t("sections.customProducts.p1")}</Paragraph>
                <Paragraph>{t("sections.customProducts.p2")}</Paragraph>
                <Paragraph>
                  {t.rich("sections.customProducts.p3", {
                    refundPolicy: (chunks) => <StrongMark>{chunks}</StrongMark>,
                  })}
                </Paragraph>
                <Paragraph>{t("sections.customProducts.p4")}</Paragraph>
              </Box>

              <Box component="section" aria-labelledby="payment-prices">
                <SectionTitle id="payment-prices">{t("sections.paymentPrices.title")}</SectionTitle>
                <Paragraph>{t("sections.paymentPrices.p1")}</Paragraph>
                <Paragraph>{t("sections.paymentPrices.p2")}</Paragraph>
                <Paragraph>{t("sections.paymentPrices.p3")}</Paragraph>
                <Paragraph>{t("sections.paymentPrices.p4")}</Paragraph>
              </Box>

              <Box component="section" aria-labelledby="cancellation-refunds">
                <SectionTitle id="cancellation-refunds">
                  {t("sections.cancellationRefunds.title")}
                </SectionTitle>
                <Paragraph>{t("sections.cancellationRefunds.p1")}</Paragraph>
                <Paragraph>{t("sections.cancellationRefunds.p2")}</Paragraph>
                <Paragraph>{t("sections.cancellationRefunds.p3")}</Paragraph>
                <Paragraph>{t("sections.cancellationRefunds.p4")}</Paragraph>
                <Paragraph>{t("sections.cancellationRefunds.p5")}</Paragraph>
              </Box>

              <Box component="section" aria-labelledby="production-shipping">
                <SectionTitle id="production-shipping">
                  {t("sections.productionShipping.title")}
                </SectionTitle>
                <Paragraph>{t("sections.productionShipping.p1")}</Paragraph>
                <Paragraph>{t("sections.productionShipping.p2")}</Paragraph>
                <Paragraph>{t("sections.productionShipping.p3")}</Paragraph>
                <Paragraph>{t("sections.productionShipping.p4")}</Paragraph>
              </Box>

              <Box component="section" aria-labelledby="designer-provider-responsibility">
                <SectionTitle id="designer-provider-responsibility">
                  {t("sections.designerProviderResponsibility.title")}
                </SectionTitle>
                <Paragraph>{t("sections.designerProviderResponsibility.p1")}</Paragraph>
                <Paragraph>{t("sections.designerProviderResponsibility.intro")}</Paragraph>
                <BulletList items={designerItems} />
                <Paragraph>{t("sections.designerProviderResponsibility.p2")}</Paragraph>
              </Box>

              <Box component="section" aria-labelledby="intellectual-property">
                <SectionTitle id="intellectual-property">
                  {t("sections.intellectualProperty.title")}
                </SectionTitle>
                <Paragraph>{t("sections.intellectualProperty.p1")}</Paragraph>
                <Paragraph>{t("sections.intellectualProperty.intro")}</Paragraph>
                <BulletList items={ipItems} />
                <Paragraph>{t("sections.intellectualProperty.p2")}</Paragraph>
                <Paragraph>{t("sections.intellectualProperty.p3")}</Paragraph>
              </Box>

              <Box component="section" aria-labelledby="prohibited-content">
                <SectionTitle id="prohibited-content">
                  {t("sections.prohibitedContent.title")}
                </SectionTitle>
                <Paragraph>{t("sections.prohibitedContent.intro")}</Paragraph>
                <BulletList items={prohibitedContentItems} />
                <Paragraph>{t("sections.prohibitedContent.p1")}</Paragraph>
                <Paragraph>{t("sections.prohibitedContent.p2")}</Paragraph>
              </Box>

              <Box component="section" aria-labelledby="order-content-responsibility">
                <SectionTitle id="order-content-responsibility">
                  {t("sections.orderContentResponsibility.title")}
                </SectionTitle>
                <Paragraph>{t("sections.orderContentResponsibility.p1")}</Paragraph>
                <Paragraph>{t("sections.orderContentResponsibility.p2")}</Paragraph>
                <Paragraph>{t("sections.orderContentResponsibility.p3")}</Paragraph>
                <Paragraph>{t("sections.orderContentResponsibility.p4")}</Paragraph>
              </Box>

              <Box component="section" aria-labelledby="platform-ownership">
                <SectionTitle id="platform-ownership">
                  {t("sections.platformOwnership.title")}
                </SectionTitle>
                <Paragraph>{t("sections.platformOwnership.p1")}</Paragraph>
                <Paragraph>{t("sections.platformOwnership.p2")}</Paragraph>
                <Paragraph>{t("sections.platformOwnership.p3")}</Paragraph>
              </Box>

              <Box component="section" aria-labelledby="buyer-designer-relationship">
                <SectionTitle id="buyer-designer-relationship">
                  {t("sections.buyerDesignerRelationship.title")}
                </SectionTitle>
                <Paragraph>{t("sections.buyerDesignerRelationship.p1")}</Paragraph>
                <Paragraph>{t("sections.buyerDesignerRelationship.p2")}</Paragraph>
                <Paragraph>{t("sections.buyerDesignerRelationship.p3")}</Paragraph>
              </Box>

              <Box component="section" aria-labelledby="prohibited-use">
                <SectionTitle id="prohibited-use">{t("sections.prohibitedUse.title")}</SectionTitle>
                <Paragraph>{t("sections.prohibitedUse.intro")}</Paragraph>
                <BulletList items={prohibitedUseItems} />
              </Box>

              <Box component="section" aria-labelledby="third-party-services">
                <SectionTitle id="third-party-services">
                  {t("sections.thirdPartyServices.title")}
                </SectionTitle>
                <Paragraph>{t("sections.thirdPartyServices.p1")}</Paragraph>
                <Paragraph>{t("sections.thirdPartyServices.p2")}</Paragraph>
                <Paragraph>{t("sections.thirdPartyServices.p3")}</Paragraph>
              </Box>

              <Box component="section" aria-labelledby="service-availability">
                <SectionTitle id="service-availability">
                  {t("sections.serviceAvailability.title")}
                </SectionTitle>
                <Paragraph>{t("sections.serviceAvailability.p1")}</Paragraph>
                <Paragraph>{t("sections.serviceAvailability.p2")}</Paragraph>
                <Paragraph>{t("sections.serviceAvailability.p3")}</Paragraph>
              </Box>

              <Box component="section" aria-labelledby="limitation-of-liability">
                <SectionTitle id="limitation-of-liability">
                  {t("sections.limitationOfLiability.title")}
                </SectionTitle>
                <Paragraph>{t("sections.limitationOfLiability.p1")}</Paragraph>
                <Paragraph>{t("sections.limitationOfLiability.p2")}</Paragraph>
                <Paragraph>{t("sections.limitationOfLiability.p3")}</Paragraph>
              </Box>

              <Box component="section" aria-labelledby="indemnification">
                <SectionTitle id="indemnification">{t("sections.indemnification.title")}</SectionTitle>
                <Paragraph>{t("sections.indemnification.p1")}</Paragraph>
                <Paragraph>{t("sections.indemnification.p2")}</Paragraph>
              </Box>

              <Box component="section" aria-labelledby="suspension-termination">
                <SectionTitle id="suspension-termination">
                  {t("sections.suspensionTermination.title")}
                </SectionTitle>
                <Paragraph>{t("sections.suspensionTermination.p1")}</Paragraph>
                <Paragraph>{t("sections.suspensionTermination.p2")}</Paragraph>
                <Paragraph>{t("sections.suspensionTermination.p3")}</Paragraph>
              </Box>

              <Box component="section" aria-labelledby="changes-to-terms">
                <SectionTitle id="changes-to-terms">{t("sections.changesToTerms.title")}</SectionTitle>
                <Paragraph>{t("sections.changesToTerms.p1")}</Paragraph>
                <Paragraph>{t("sections.changesToTerms.p2")}</Paragraph>
                <Paragraph>{t("sections.changesToTerms.p3")}</Paragraph>
                <Paragraph>{t("sections.changesToTerms.p4")}</Paragraph>
              </Box>

              <Box component="section" aria-labelledby="privacy">
                <SectionTitle id="privacy">{t("sections.privacy.title")}</SectionTitle>
                <Paragraph>
                  {t.rich("sections.privacy.p1", {
                    privacyLink: (chunks) => (
                      <Box component={Link} href={PageUrls.Website.PrivacyPolicy} sx={inlineLinkSx}>
                        {chunks}
                      </Box>
                    ),
                  })}
                </Paragraph>
                <Paragraph>{t("sections.privacy.p2")}</Paragraph>
              </Box>

              <Box component="section" aria-labelledby="severability">
                <SectionTitle id="severability">{t("sections.severability.title")}</SectionTitle>
                <Paragraph>{t("sections.severability.p1")}</Paragraph>
              </Box>

              <Box component="section" aria-labelledby="no-waiver">
                <SectionTitle id="no-waiver">{t("sections.noWaiver.title")}</SectionTitle>
                <Paragraph>{t("sections.noWaiver.p1")}</Paragraph>
              </Box>

              <Box component="section" aria-labelledby="governing-law">
                <SectionTitle id="governing-law">{t("sections.governingLaw.title")}</SectionTitle>
                <Paragraph>
                  {t.rich("sections.governingLaw.p1", {
                    strong: (chunks) => <StrongMark>{chunks}</StrongMark>,
                  })}
                </Paragraph>
                <Paragraph>{t("sections.governingLaw.p2")}</Paragraph>
                <Paragraph>{t("sections.governingLaw.p3")}</Paragraph>
                <Paragraph>
                  <StrongMark>{t("sections.governingLaw.note")}</StrongMark>
                </Paragraph>
              </Box>

              <Box component="section" aria-labelledby="contact">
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
                    <StrongMark>{t("sections.contact.emailLabel")}: </StrongMark>
                    {t("sections.contact.email")}
                  </Typography>
                  <Typography sx={{ ...bodySx, mb: 0 }}>
                    <StrongMark>{t("sections.contact.phoneLabel")}: </StrongMark>
                    {t("sections.contact.phone")}
                  </Typography>
                  <Typography sx={{ ...bodySx, mb: 0 }}>
                    <StrongMark>{t("sections.contact.addressLabel")}: </StrongMark>
                    {t("sections.contact.address")}
                  </Typography>
                </Box>
              </Box>

              <Box
                sx={{
                  borderTop: `1px solid ${BORDER}`,
                  mt: { xs: 4, md: 5 },
                  pt: 3,
                }}>
                <Paragraph>
                  <StrongMark>{t("closing")}</StrongMark>
                </Paragraph>
                <Typography
                  sx={{
                    color: "var(--ink-400)",
                    fontSize: "0.8125rem",
                    fontWeight: 500,
                    mt: 1,
                  }}>
                  {lastUpdated}
                </Typography>
              </Box>
            </Box>
          </Box>
        </Section>
      </FullWidthLayout>
    </Box>
  );
}
