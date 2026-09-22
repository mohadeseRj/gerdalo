import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { FullWidthLayout } from "@/components/website";
import { WHITE } from "@/components/website/GerdaloUI";
import { PageUrls } from "@/lib/pages";

function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <Typography
      component="h2"
      sx={{
        fontSize: "1.1875rem",
        fontWeight: 700,
        letterSpacing: "-0.015em",
        mb: 1,
        mt: 3,
        lineHeight: 1.35,
        color: "text.primary",
      }}
    >
      {children}
    </Typography>
  );
}

function SubHeading({ children }: { children: React.ReactNode }) {
  return (
    <Typography
      component="h3"
      sx={{
        fontSize: "1.0625rem",
        fontWeight: 700,
        mb: 0.75,
        mt: 2.5,
        lineHeight: 1.4,
        color: "text.primary",
      }}
    >
      {children}
    </Typography>
  );
}

function Paragraph({ children }: { children: React.ReactNode }) {
  return (
    <Typography
      sx={{
        color: "text.secondary",
        lineHeight: 1.85,
        mb: 1.75,
        fontSize: "0.9375rem",
        "& a": {
          color: "primary.main",
          fontWeight: 500,
          textDecoration: "underline",
          textUnderlineOffset: "3px",
          "&:hover": { color: "primary.dark" },
        },
      }}
    >
      {children}
    </Typography>
  );
}

export default function CookiePolicyView() {
  const t = useTranslations("common.cookie.policy");
  const tCms = useTranslations("common.website.cms");

  return (
    <FullWidthLayout sx={{ py: { xs: 6, md: 8 }, bgcolor: WHITE, scrollMarginTop: 80 }}>
      <Container maxWidth="lg">
        <Box
          sx={{
            bgcolor: "background.paper",
            borderRadius: 3,
            boxShadow: "0 2px 8px rgba(0,0,0,0.06), 0 1px 2px rgba(0,0,0,0.04)",
            border: "1px solid",
            borderColor: "divider",
            overflow: "hidden",
          }}
        >
          <Box sx={{ height: 4, bgcolor: "primary.main", opacity: 0.9 }} />
          <Box sx={{ px: { xs: 2.5, sm: 4 }, pt: 4, pb: { xs: 4, sm: 6 } }}>
            <Typography
              component="span"
              sx={{
                display: "inline-block",
                fontSize: "0.6875rem",
                fontWeight: 700,
                letterSpacing: "0.12em",
                textTransform: "uppercase",
                color: "primary.main",
                mb: 2,
              }}
            >
              {tCms("legal")}
            </Typography>

            <Typography
              component="h1"
              sx={{
                fontWeight: 800,
                color: "text.primary",
                letterSpacing: "-0.025em",
                fontSize: { xs: "1.5rem", sm: "1.875rem", md: "2.125rem" },
                lineHeight: 1.25,
                mb: 3,
              }}
            >
              {t("title")}
            </Typography>

            <Paragraph>{t("intro1")}</Paragraph>
            <Paragraph>{t("intro2")}</Paragraph>

            <SectionHeading>{t("whatIsTitle")}</SectionHeading>
            <Paragraph>{t("whatIs1")}</Paragraph>
            <Paragraph>{t("whatIs2")}</Paragraph>

            <SectionHeading>{t("typesTitle")}</SectionHeading>
            <SubHeading>{t("essentialTitle")}</SubHeading>
            <Paragraph>{t("essential1")}</Paragraph>
            <Paragraph>{t("essential2")}</Paragraph>
            <SubHeading>{t("functionalTitle")}</SubHeading>
            <Paragraph>{t("functional1")}</Paragraph>
            <SubHeading>{t("analyticsTitle")}</SubHeading>
            <Paragraph>{t("analytics1")}</Paragraph>
            <Paragraph>{t("analytics2")}</Paragraph>
            <SubHeading>{t("adsTitle")}</SubHeading>
            <Paragraph>{t("ads1")}</Paragraph>
            <Paragraph>{t("ads2")}</Paragraph>

            <SectionHeading>{t("consentTitle")}</SectionHeading>
            <Paragraph>{t("consent1")}</Paragraph>
            <Paragraph>{t("consent2")}</Paragraph>
            <Paragraph>{t("consent3")}</Paragraph>

            <SectionHeading>{t("manageTitle")}</SectionHeading>
            <Paragraph>{t("manage1")}</Paragraph>
            <Paragraph>{t("manage2")}</Paragraph>

            <SectionHeading>{t("changesTitle")}</SectionHeading>
            <Paragraph>{t("changes1")}</Paragraph>

            <SectionHeading>{t("contactTitle")}</SectionHeading>
            <Paragraph>
              {t.rich("contact1", {
                contactLink: (chunks) => (
                  <Box component={Link} href={PageUrls.Website.Contact}>
                    {chunks}
                  </Box>
                ),
              })}
            </Paragraph>
          </Box>
        </Box>
      </Container>
    </FullWidthLayout>
  );
}
