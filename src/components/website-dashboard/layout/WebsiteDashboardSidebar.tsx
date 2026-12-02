"use client";

import React, { useState, useEffect, useMemo } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { Link, usePathname } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import SiteLogo from "@/components/website/SiteLogo";
import { styled } from "@mui/material/styles";
import MuiAccordion, { AccordionProps } from "@mui/material/Accordion";
import MuiAccordionSummary, { AccordionSummaryProps } from "@mui/material/AccordionSummary";
import MuiAccordionDetails from "@mui/material/AccordionDetails";
import ArrowForwardIosSharpIcon from "@mui/icons-material/ArrowForwardIosSharp";
import DashboardOutlinedIcon from "@mui/icons-material/DashboardOutlined";
import AdminPanelSettingsOutlinedIcon from "@mui/icons-material/AdminPanelSettingsOutlined";
import SecurityOutlinedIcon from "@mui/icons-material/SecurityOutlined";
import ArticleOutlinedIcon from "@mui/icons-material/ArticleOutlined";
import CategoryOutlinedIcon from "@mui/icons-material/CategoryOutlined";
import LocalOfferOutlinedIcon from "@mui/icons-material/LocalOfferOutlined";
import ChatBubbleOutlineOutlinedIcon from "@mui/icons-material/ChatBubbleOutlineOutlined";
import ContactMailOutlinedIcon from "@mui/icons-material/ContactMailOutlined";
import SearchOutlinedIcon from "@mui/icons-material/SearchOutlined";
import RedirectIcon from "@mui/icons-material/CompareArrowsOutlined";
import SettingsOutlinedIcon from "@mui/icons-material/SettingsOutlined";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import type { MenuBadgesData } from "@/services/websiteMenuBadgesService";
import { useTranslations } from "next-intl";
import { useAuth } from "@/contexts/AuthContext";
import { hasPermission, SIDEBAR_PERMISSIONS } from "@/lib/permissions";

const Accordion = styled((props: AccordionProps) => (
  <MuiAccordion disableGutters elevation={0} square {...props} />
))(({ theme }) => ({
  border: `1px solid ${theme.palette.divider}`,
  "&:not(:last-child)": { borderBottom: 0 },
  "&::before": { display: "none" },
}));

const AccordionSummary = styled((props: AccordionSummaryProps) => (
  <MuiAccordionSummary expandIcon={<ArrowForwardIosSharpIcon sx={{ fontSize: "0.9rem" }} />} {...props} />
))(({ theme }) => ({
  backgroundColor: "transparent",
  flexDirection: "row-reverse",
  minHeight: 48,
  "&:hover": {
    backgroundColor: theme.palette.action.hover,
  },
  "&.Mui-expanded": {
    backgroundColor: theme.palette.action.hover,
  },
  "& .MuiAccordionSummary-expandIconWrapper.Mui-expanded": {
    transform: "rotate(90deg)",
  },
  "& .MuiAccordionSummary-content": { margin: 0 },
}));

const AccordionDetails = styled(MuiAccordionDetails)(({ theme }) => ({
  padding: theme.spacing(2),
}));

interface WebsiteDashboardSidebarProps {
  toggleActive: () => void;
  menuBadges?: MenuBadgesData | null;
}

type SidebarLink = {
  href: string;
  titleKey: string;
  icon: string;
  exact?: boolean;
  badgeKey?: keyof MenuBadgesData;
  permission?: string;
};

const OVERVIEW_LINKS: SidebarLink[] = [
  {
    href: PageUrls.WebsiteDashboard.Base,
    titleKey: "sidebar.dashboard",
    icon: "dashboard",
    exact: true,
    permission: SIDEBAR_PERMISSIONS.dashboard,
  },
  {
    href: PageUrls.WebsiteDashboard.Admins,
    titleKey: "sidebar.admins",
    icon: "admin_panel_settings",
    exact: false,
    permission: SIDEBAR_PERMISSIONS.admins,
  },
  {
    href: PageUrls.WebsiteDashboard.Roles,
    titleKey: "sidebar.roles",
    icon: "security",
    exact: false,
    permission: SIDEBAR_PERMISSIONS.roles,
  },
];

const BLOG_LINKS: SidebarLink[] = [
  {
    href: PageUrls.WebsiteDashboard.Blog,
    titleKey: "sidebar.posts",
    icon: "article",
    exact: true,
    permission: SIDEBAR_PERMISSIONS.blogPosts,
  },
  {
    href: PageUrls.WebsiteDashboard.BlogCategories,
    titleKey: "sidebar.categories",
    icon: "category",
    exact: false,
    permission: SIDEBAR_PERMISSIONS.blogCategories,
  },
  {
    href: PageUrls.WebsiteDashboard.BlogTags,
    titleKey: "sidebar.tags",
    icon: "local_offer",
    exact: false,
    permission: SIDEBAR_PERMISSIONS.blogTags,
  },
  {
    href: PageUrls.WebsiteDashboard.BlogAuthors,
    titleKey: "sidebar.authors",
    icon: "admin_panel_settings",
    exact: false,
    permission: SIDEBAR_PERMISSIONS.blogAuthors,
  },
  {
    href: PageUrls.WebsiteDashboard.BlogComments,
    titleKey: "sidebar.comments",
    icon: "chat_bubble",
    exact: false,
    badgeKey: "blog_comments",
    permission: SIDEBAR_PERMISSIONS.blogComments,
  },
];

const CATALOG_LINKS: SidebarLink[] = [
  { href: PageUrls.WebsiteDashboard.CatalogProducts, titleKey: "sidebar.catalogProducts", icon: "inventory_2", permission: SIDEBAR_PERMISSIONS.catalogProducts },
  { href: PageUrls.WebsiteDashboard.CatalogTaxonomies, titleKey: "sidebar.catalogTaxonomies", icon: "local_offer", permission: SIDEBAR_PERMISSIONS.catalogTaxonomies },
  { href: PageUrls.WebsiteDashboard.Designers, titleKey: "sidebar.designers", icon: "group", permission: SIDEBAR_PERMISSIONS.designers },
  { href: PageUrls.WebsiteDashboard.DesignerProductTypes, titleKey: "sidebar.designerProductTypes", icon: "tune", permission: SIDEBAR_PERMISSIONS.designerProductTypes },
  { href: PageUrls.WebsiteDashboard.DesignerProductReviews, titleKey: "sidebar.designerProductReviews", icon: "rule", permission: SIDEBAR_PERMISSIONS.designerProductReviews },
  { href: PageUrls.WebsiteDashboard.CatalogCategories, titleKey: "sidebar.catalogCategories", icon: "category", permission: SIDEBAR_PERMISSIONS.catalogCategories },
  { href: PageUrls.WebsiteDashboard.CatalogLanguages, titleKey: "sidebar.catalogLanguages", icon: "language", permission: SIDEBAR_PERMISSIONS.catalogLanguages },
];

const CONTENT_LINKS: SidebarLink[] = [
  { href: PageUrls.WebsiteDashboard.HomepageSettings, titleKey: "homepageSettings.title", icon: "article", permission: SIDEBAR_PERMISSIONS.homepageSettings },
  {
    href: PageUrls.WebsiteDashboard.ContactForms,
    titleKey: "sidebar.contactForms",
    icon: "contact_mail",
    badgeKey: "contact_form",
    permission: SIDEBAR_PERMISSIONS.contactForms,
  },
];

const SEO_ACCORDION_SUB_ITEMS: SidebarLink[] = [
  {
    href: PageUrls.WebsiteDashboard.SEOData,
    titleKey: "sidebar.seoData",
    icon: "seo_search",
    permission: SIDEBAR_PERMISSIONS.seoData,
  },
  {
    href: PageUrls.WebsiteDashboard.SEOSettings,
    titleKey: "sidebar.settings",
    icon: "seo_settings",
    permission: SIDEBAR_PERMISSIONS.seoSettings,
  },
];

const renderIcon = (icon: string) => {
  switch (icon) {
    case "dashboard":
      return <DashboardOutlinedIcon sx={{ fontSize: "1.25rem" }} />;
    case "admin_panel_settings":
      return <AdminPanelSettingsOutlinedIcon sx={{ fontSize: "1.25rem" }} />;
    case "security":
      return <SecurityOutlinedIcon sx={{ fontSize: "1.25rem" }} />;
    case "article":
      return <ArticleOutlinedIcon sx={{ fontSize: "1.25rem" }} />;
    case "category":
      return <CategoryOutlinedIcon sx={{ fontSize: "1.25rem" }} />;
    case "local_offer":
      return <LocalOfferOutlinedIcon sx={{ fontSize: "1.25rem" }} />;
    case "language":
      return <SettingsOutlinedIcon sx={{ fontSize: "1.25rem" }} />;
    case "chat_bubble":
      return <ChatBubbleOutlineOutlinedIcon sx={{ fontSize: "1.25rem" }} />;
    case "contact_mail":
      return <ContactMailOutlinedIcon sx={{ fontSize: "1.25rem" }} />;
    case "seo_search":
      return <SearchOutlinedIcon sx={{ fontSize: "1.25rem" }} />;
    case "seo_redirect":
      return <RedirectIcon sx={{ fontSize: "1.25rem" }} />;
    case "seo_settings":
      return <SettingsOutlinedIcon sx={{ fontSize: "1.25rem" }} />;
    default:
      return <ArticleOutlinedIcon sx={{ fontSize: "1.25rem" }} />;
  }
};

function MenuBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <Box
      component="span"
      sx={{
        minWidth: 18,
        height: 18,
        px: 0.5,
        borderRadius: 9,
        bgcolor: "primary.main",
        color: "primary.contrastText",
        fontSize: "0.7rem",
        fontWeight: 600,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        ml: 0.5,
      }}
    >
      {count > 99 ? "99+" : count}
    </Box>
  );
}

const SEO_ACCORDION_PANEL = "panelSEO";

export default function WebsiteDashboardSidebar({ toggleActive, menuBadges }: WebsiteDashboardSidebarProps) {
  const pathname = usePathname();
  const t = useTranslations("common.dashboard");
  const { user } = useAuth();
  const [expanded, setExpanded] = useState<string | false>(false);

  const permissions = user?.permissions;

  const overviewLinks = useMemo(
    () => OVERVIEW_LINKS.filter((item) => hasPermission(permissions, item.permission)),
    [permissions]
  );
  const blogLinks = useMemo(
    () => BLOG_LINKS.filter((item) => hasPermission(permissions, item.permission)),
    [permissions]
  );
  const catalogLinks = useMemo(
    () => CATALOG_LINKS.filter((item) => hasPermission(permissions, item.permission)),
    [permissions]
  );
  const contentLinks = useMemo(
    () => CONTENT_LINKS.filter((item) => hasPermission(permissions, item.permission)),
    [permissions]
  );
  const seoSubItems = useMemo(
    () => SEO_ACCORDION_SUB_ITEMS.filter((item) => hasPermission(permissions, item.permission)),
    [permissions]
  );
  const canSeeRedirects = hasPermission(permissions, SIDEBAR_PERMISSIONS.seoRedirects);
  const showSeoSection = seoSubItems.length > 0 || canSeeRedirects;

  const isSeoSectionActive =
    pathname?.replace(/\/$/, "").startsWith(PageUrls.WebsiteDashboard.SEOData.replace(/\/$/, "")) ||
    pathname?.replace(/\/$/, "").startsWith(PageUrls.WebsiteDashboard.SEOSettings.replace(/\/$/, ""));
  useEffect(() => {
    if (isSeoSectionActive) setExpanded(SEO_ACCORDION_PANEL);
  }, [isSeoSectionActive]);

  const handleAccordionChange = (panel: string) => (_: React.SyntheticEvent, newExpanded: boolean) => {
    setExpanded(newExpanded ? panel : false);
  };

  const isLinkActive = (href: string, exact?: boolean) => {
    if (!pathname || !href) return false;
    const p = pathname.replace(/\/$/, "") || "/";
    const h = href.replace(/\/$/, "") || "/";
    if (exact) return p === h;
    return p === h || p.startsWith(h + "/");
  };

  return (
    <Box className="leftSidebarDark hide-for-horizontal-nav">
      <Box className="left-sidebar-menu">
        <Box className="logo">
          <Link href={PageUrls.WebsiteDashboard.Base}>
            <SiteLogo imageHeight={40} />
          </Link>
        </Box>

        <Box className="burger-menu" onClick={toggleActive}>
          <Typography component="span" className="top-bar" />
          <Typography component="span" className="middle-bar" />
          <Typography component="span" className="bottom-bar" />
        </Box>

        <Box className="sidebar-inner">
          <Box className="sidebar-menu">
            <Box
              component={Link}
              href={PageUrls.Website.Home}
              target="_blank"
              rel="noopener noreferrer"
              className="sidebar-menu-link"
              sx={{ display: "flex", alignItems: "center", gap: 1, fontSize: "0.875rem", color: "text.secondary", "&:hover": { color: "primary.main" } }}
            >
              <OpenInNewIcon sx={{ fontSize: "1.1rem" }} />
              <Typography component="span" className="title">
                {t("sidebar.openWebsite")}
              </Typography>
            </Box>

            {overviewLinks.length > 0 && (
              <>
                <Typography
                  component="span"
                  className="sub-title"
                  sx={{ display: "block", fontWeight: 500, textTransform: "uppercase" }}
                >
                  {t("sidebar.overview")}
                </Typography>
                {overviewLinks.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`sidebar-menu-link ${isLinkActive(item.href, item.exact) ? "active" : ""}`}
                  >
                    {renderIcon(item.icon)}
                    <Typography component="span" className="title">
                      {t(item.titleKey)}
                    </Typography>
                  </Link>
                ))}
              </>
            )}

            {blogLinks.length > 0 && (
              <>
                <Typography
                  component="span"
                  className="sub-title"
                  sx={{ display: "block", fontWeight: 500, textTransform: "uppercase" }}
                >
                  {t("sidebar.blog")}
                </Typography>
                {blogLinks.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`sidebar-menu-link ${isLinkActive(item.href, item.exact) ? "active" : ""}`}
                  >
                    {renderIcon(item.icon)}
                    <Typography component="span" className="title">
                      {t(item.titleKey)}
                    </Typography>
                    {item.badgeKey && menuBadges && (
                      <MenuBadge count={menuBadges[item.badgeKey] ?? 0} />
                    )}
                  </Link>
                ))}
              </>
            )}

            {catalogLinks.length > 0 && (
              <>
                <Typography component="span" className="sub-title" sx={{ display: "block", fontWeight: 500, textTransform: "uppercase" }}>
                  {t("sidebar.catalog")}
                </Typography>
                {catalogLinks.map((item) => (
                  <Link key={item.href} href={item.href} className={`sidebar-menu-link ${isLinkActive(item.href, false) ? "active" : ""}`}>
                    {renderIcon(item.icon)}
                    <Typography component="span" className="title">{t(item.titleKey)}</Typography>
                  </Link>
                ))}
              </>
            )}

            {contentLinks.length > 0 && (
              <>
                <Typography
                  component="span"
                  className="sub-title"
                  sx={{ display: "block", fontWeight: 500, textTransform: "uppercase" }}
                >
                  {t("sidebar.content")}
                </Typography>
                {contentLinks.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`sidebar-menu-link ${isLinkActive(item.href, false) ? "active" : ""}`}
                  >
                    {renderIcon(item.icon)}
                    <Typography component="span" className="title">
                      {t(item.titleKey)}
                    </Typography>
                    {item.badgeKey && menuBadges && (
                      <MenuBadge count={menuBadges[item.badgeKey] ?? 0} />
                    )}
                  </Link>
                ))}
              </>
            )}

            {showSeoSection && (
              <>
                <Typography
                  component="span"
                  className="sub-title"
                  sx={{ display: "block", fontWeight: 500, textTransform: "uppercase" }}
                >
                  {t("sidebar.seo")}
                </Typography>
                {seoSubItems.length > 0 && (
                  <Accordion
                    expanded={expanded === SEO_ACCORDION_PANEL}
                    onChange={handleAccordionChange(SEO_ACCORDION_PANEL)}
                    className="mat-accordion"
                  >
                    <AccordionSummary
                      className="mat-summary"
                      aria-controls={`${SEO_ACCORDION_PANEL}d-content`}
                      id={`${SEO_ACCORDION_PANEL}d-header`}
                    >
                      {renderIcon("seo_search")}
                      <Typography component="span" className="title">
                        {t("sidebar.seo")}
                      </Typography>
                    </AccordionSummary>
                    <AccordionDetails className="mat-details">
                      <ul className="sidebar-sub-menu">
                        {seoSubItems.map((item) => (
                          <li key={item.href} className="sidemenu-item">
                            <Link
                              href={item.href}
                              className={`sidemenu-link ${isLinkActive(item.href, false) ? "active" : ""}`}
                            >
                              {t(item.titleKey)}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </AccordionDetails>
                  </Accordion>
                )}
                {canSeeRedirects && (
                  <Link
                    href={PageUrls.WebsiteDashboard.SEORedirects}
                    className={`sidebar-menu-link ${isLinkActive(PageUrls.WebsiteDashboard.SEORedirects, false) ? "active" : ""}`}
                  >
                    {renderIcon("seo_redirect")}
                    <Typography component="span" className="title">
                      {t("sidebar.redirects")}
                    </Typography>
                  </Link>
                )}
              </>
            )}
          </Box>
        </Box>
      </Box>
    </Box>
  );
}
