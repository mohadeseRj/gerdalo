import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import { useLocale, useTranslations } from "next-intl";
import { FullWidthLayout } from "@/components/website";
import { WHITE } from "@/components/website/GerdaloUI";
import { formatBlogDate } from "@/lib/blog-utils";
import { rewriteWordpressMediaHtml, rewriteWordpressMediaUrl } from "@/lib/wordpress-media";
import type { Page } from "@/types/page";

interface CmsPageViewProps {
  page: Page;
}

/**
 * Renders a single CMS page (e.g. privacy policy, terms) with a polished article layout:
 * content card, clear hierarchy, and rich body styling so it doesn’t look like raw HTML.
 */
export default function CmsPageView({ page }: CmsPageViewProps) {
  const t = useTranslations("common.website.cms");
  const lastUpdated =
    page.updated_at &&
    new Date(page.updated_at).toLocaleDateString(undefined, {
      year: "numeric",
      month: "long",
      day: "numeric",
    });

  return (
    <FullWidthLayout sx={{ py: { xs: 6, md: 8 }, bgcolor: WHITE, scrollMarginTop: 80 }}>
      <Container maxWidth="lg">
        <Box>
          {/* Article card — gives the page a clear “document” frame */}
          <Box
            sx={{
              bgcolor: "background.paper",
              borderRadius: 3,
              boxShadow: "0 2px 8px rgba(0,0,0,0.06), 0 1px 2px rgba(0,0,0,0.04)",
              border: "1px solid",
              borderColor: "divider",
              overflow: "hidden",
            }}>
            {/* Top accent strip */}
            <Box
              sx={{
                height: 4,
                bgcolor: "primary.main",
                opacity: 0.9,
              }}
            />

            <Box sx={{ px: { xs: 2.5, sm: 4 }, pt: 4, pb: { xs: 4, sm: 6 } }}>
              {/* Label */}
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
                }}>
                {t("legal")}
              </Typography>

              {/* Title */}
              <Typography
                variant="h1"
                component="h1"
                sx={{
                  fontWeight: 800,
                  color: "text.primary",
                  letterSpacing: "-0.025em",
                  fontSize: { xs: "1.5rem", sm: "1.875rem", md: "2.125rem" },
                  lineHeight: 1.25,
                  mb: 1.5,
                }}>
                {page.title}
              </Typography>

              {/* Description + last updated */}
              {(page.description || lastUpdated) && (
                <Box
                  sx={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 0.75,
                    mb: 4,
                    pb: 3,
                    borderBottom: "1px solid",
                    borderColor: "divider",
                  }}>
                  {page.description && (
                    <Typography
                      sx={{
                        fontSize: "0.9375rem",
                        lineHeight: 1.65,
                        color: "text.secondary",
                      }}>
                      {page.description}
                    </Typography>
                  )}
                  {lastUpdated && (
                    <Typography
                      sx={{
                        fontSize: "0.8125rem",
                        color: "text.disabled",
                        fontWeight: 500,
                      }}>
                      {t("lastUpdated", { date: lastUpdated })}
                    </Typography>
                  )}
                </Box>
              )}

              {/* Featured image */}
              {page.featured_image?.url && (
                <Box
                  sx={{
                    position: "relative",
                    width: "100%",
                    aspectRatio: "2/1",
                    borderRadius: 2,
                    mb: 4,
                    overflow: "hidden",
                    border: "1px solid",
                    borderColor: "divider",
                  }}>
                  <Box
                    component="img"
                    src={rewriteWordpressMediaUrl(page.featured_image.url) ?? page.featured_image.url}
                    alt=""
                    sx={{
                      position: "absolute",
                      top: 0,
                      left: 0,
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                      objectPosition: "center",
                      display: "block",
                    }}
                  />
                </Box>
              )}

              {/* Body — strong defaults so minimal HTML still looks designed */}
              {page.body && (
                <Box
                  className="cms-page-body"
                  sx={{
                    color: "text.primary",
                    fontSize: "1rem",
                    lineHeight: 1.75,
                    "& > *:first-of-type": { mt: 0 },
                    "& h1": {
                      fontSize: "1.375rem",
                      fontWeight: 800,
                      letterSpacing: "-0.02em",
                      mb: 1.25,
                      mt: 3.5,
                      lineHeight: 1.3,
                      color: "text.primary",
                    },
                    "& h2": {
                      fontSize: "1.1875rem",
                      fontWeight: 700,
                      letterSpacing: "-0.015em",
                      mb: 1,
                      mt: 3,
                      lineHeight: 1.35,
                      color: "text.primary",
                    },
                    "& h3": {
                      fontSize: "1.0625rem",
                      fontWeight: 700,
                      mb: 0.75,
                      mt: 2.5,
                      lineHeight: 1.4,
                      color: "text.primary",
                    },
                    "& p": {
                      color: "text.secondary",
                      lineHeight: 1.85,
                      mb: 1.75,
                      fontSize: "0.9375rem",
                      "&:last-child": { mb: 0 },
                    },
                    "& ul": {
                      pl: 2.5,
                      mb: 1.75,
                      color: "text.secondary",
                      "& li": {
                        mb: 0.6,
                        lineHeight: 1.7,
                        fontSize: "0.9375rem",
                        "&::marker": { color: "primary.main" },
                      },
                    },
                    "& ol": {
                      pl: 2.5,
                      mb: 1.75,
                      color: "text.secondary",
                      counterReset: "item",
                      "& li": {
                        mb: 0.6,
                        lineHeight: 1.7,
                        fontSize: "0.9375rem",
                      },
                    },
                    "& blockquote": {
                      borderLeft: "4px solid",
                      borderColor: "primary.main",
                      pl: 2.5,
                      ml: 0,
                      mr: 0,
                      my: 2.5,
                      fontStyle: "italic",
                      color: "text.secondary",
                      "& p": { mb: 0, color: "inherit" },
                    },
                    "& pre": {
                      bgcolor: "grey.100",
                      borderRadius: 2,
                      p: 2.5,
                      overflow: "auto",
                      fontSize: "0.8125rem",
                      fontFamily: "monospace",
                      mb: 2,
                      border: "1px solid",
                      borderColor: "divider",
                    },
                    "& code": {
                      bgcolor: "grey.100",
                      border: "1px solid",
                      borderColor: "divider",
                      px: 0.75,
                      py: 0.2,
                      borderRadius: 1,
                      fontSize: "0.875em",
                      fontFamily: "monospace",
                    },
                    "& pre code": { bgcolor: "transparent", border: "none", p: 0 },
                    "& a": {
                      color: "primary.main",
                      fontWeight: 500,
                      textDecoration: "underline",
                      textUnderlineOffset: "3px",
                      "&:hover": { color: "primary.dark" },
                    },
                    "& hr": {
                      border: "none",
                      borderTop: "1px solid",
                      borderColor: "divider",
                      my: 3,
                    },
                    "& strong": { fontWeight: 700, color: "text.primary" },
                    "& img": {
                      maxWidth: "100%",
                      height: "auto",
                      borderRadius: 2,
                      border: "1px solid",
                      borderColor: "divider",
                      my: 1.5,
                      display: "block",
                    },
                    "& table": {
                      width: "100%",
                      borderCollapse: "collapse",
                      fontSize: "0.9375rem",
                      mb: 2,
                      "& th, & td": {
                        border: "1px solid",
                        borderColor: "divider",
                        px: 2,
                        py: 1.25,
                        textAlign: "left",
                      },
                      "& th": {
                        bgcolor: "grey.50",
                        fontWeight: 600,
                        color: "text.primary",
                      },
                      "& td": { color: "text.secondary" },
                    },
                  }}
                  dangerouslySetInnerHTML={{ __html: rewriteWordpressMediaHtml(page.body) }}
                />
              )}
            </Box>
          </Box>
        </Box>
      </Container>
    </FullWidthLayout>
  );
}
