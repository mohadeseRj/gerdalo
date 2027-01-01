"use client";

import React, { useState, useEffect } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { Link, usePathname } from "@/i18n/routing";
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
import { useTranslations } from "next-intl";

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

export type PanelLink = {
  href: string;
  label: string;
  icon: string;
  exact?: boolean;
  badge?: number;
};

export type PanelNavigation = {
  baseHref: string;
  label: string;
  external?: { href: string; label: string };
  groups: {
    badge?: number;
    label: string;
    links: PanelLink[];
    accordion?: { id: string; icon: string; links: PanelLink[] };
  }[];
};

export default function PanelSidebar({
  navigation, sidebarId, toggleActive, onNavigate, toggleLabel, studio,
}: {
  navigation: PanelNavigation;
  sidebarId: string;
  toggleActive: () => void;
  onNavigate?: () => void;
  toggleLabel: string;
  studio?: boolean;
}) {
  const interfaceText = useTranslations("common.interfaceLabels");
  const pathname = usePathname();
  const isActive = (href: string, exact = false) => {
    const current = pathname?.replace(/\/$/, "") || "/";
    const target = href.replace(/\/$/, "") || "/";
    return current === target || (!exact && current.startsWith(target + "/"));
  };
  const activeAccordion = navigation.groups.find(group =>
    group.accordion?.links.some(item => pathname?.replace(/\/$/, "").startsWith(item.href.replace(/\/$/, "")))
  )?.accordion?.id;
  const [expanded, setExpanded] = useState<string | false>(false);
  useEffect(() => {
    if (activeAccordion) setExpanded(activeAccordion);
  }, [activeAccordion]);

  if (studio) return <nav id={sidebarId} aria-label={navigation.label} className="studio-sidebar">
    <Link className="studio-logo" href={navigation.baseHref} prefetch={false} onNavigate={onNavigate}>
      <SiteLogo imageHeight={44} />
    </Link>
    <Typography color="text.secondary">{navigation.label}</Typography>
    {navigation.groups.flatMap(group => group.links).map(item => (
      <Link key={item.href} href={item.href} prefetch={false} onNavigate={onNavigate}
        aria-current={isActive(item.href, item.exact) ? "page" : undefined}>
        {renderIcon(item.icon)}{item.label}
      </Link>
    ))}
  </nav>;

  return (
    <Box className="leftSidebarDark hide-for-horizontal-nav">
      <Box className="left-sidebar-menu" id={sidebarId}>
        <Box className="logo">
          <Link href={navigation.baseHref} prefetch={false} onNavigate={onNavigate}>
            <SiteLogo imageHeight={40} />
          </Link>
        </Box>

        <Box component="button" type="button" className="burger-menu" aria-label={toggleLabel}
          aria-controls={sidebarId} onClick={toggleActive} sx={{ border: 0, background: "transparent", p: 0 }}>
          <Typography component="span" className="top-bar" />
          <Typography component="span" className="middle-bar" />
          <Typography component="span" className="bottom-bar" />
        </Box>

        <Box component="nav" className="sidebar-inner" aria-label={navigation.label}>
          <Box className="sidebar-menu">
            {navigation.external && (
              <Box
                component={Link}
                href={navigation.external.href}
                target="_blank"
                rel={interfaceText("linkRelation")}
                className="sidebar-menu-link"
                sx={{ display: "flex", alignItems: "center", gap: 1, fontSize: "0.875rem", color: "text.secondary", "&:hover": { color: "primary.main" } }}
              >
                <OpenInNewIcon sx={{ fontSize: "1.1rem" }} />
                <Typography component="span" className="title">{navigation.external.label}</Typography>
              </Box>
            )}

            {navigation.groups.map(({ label, links, accordion, badge }) => (links.length > 0 || accordion) && (
              <React.Fragment key={label}>
                <Typography component="span" className="sub-title"
                  sx={{ display: "block", fontWeight: 500, textTransform: "uppercase" }}>
                  {label} {badge !== undefined && <span>({badge.toLocaleString("fa")})</span>}
                </Typography>
                {accordion && (
                  <Accordion expanded={expanded === accordion.id} className="mat-accordion"
                    onChange={(_, open) => setExpanded(open ? accordion.id : false)}>
                    <AccordionSummary className="mat-summary"
                      aria-controls={`${accordion.id}d-content`} id={`${accordion.id}d-header`}>
                      {renderIcon(accordion.icon)}
                      <Typography component="span" className="title">{label}</Typography>
                    </AccordionSummary>
                    <AccordionDetails className="mat-details">
                      <ul className="sidebar-sub-menu">
                        {accordion.links.map(item => (
                          <li key={item.href} className="sidemenu-item">
                            <Link href={item.href} prefetch={false} onNavigate={onNavigate}
                              aria-current={isActive(item.href, true) ? "page" : undefined}
                              className={`sidemenu-link ${isActive(item.href, item.exact) ? "active" : ""}`}>
                              {item.label}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </AccordionDetails>
                  </Accordion>
                )}
                {links.map(item => (
                  <Link key={item.href} href={item.href} prefetch={false} onNavigate={onNavigate}
                    aria-current={isActive(item.href, true) ? "page" : undefined}
                    className={`sidebar-menu-link ${isActive(item.href, item.exact) ? "active" : ""}`}>
                    {renderIcon(item.icon)}
                    <Typography component="span" className="title">{item.label}</Typography>
                    {!!item.badge && <MenuBadge count={item.badge} />}
                  </Link>
                ))}
              </React.Fragment>
            ))}
          </Box>
        </Box>
      </Box>
    </Box>
  );
}
