"use client";

import React, { useState, useEffect, useCallback } from "react";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemText from "@mui/material/ListItemText";
import Chip from "@mui/material/Chip";
import { Link } from "@/i18n/routing";
import { useLocale, useTranslations } from "next-intl";
import ContactMailOutlinedIcon from "@mui/icons-material/ContactMailOutlined";
import ChatBubbleOutlineOutlinedIcon from "@mui/icons-material/ChatBubbleOutlineOutlined";
import ArrowForwardOutlinedIcon from "@mui/icons-material/ArrowForwardOutlined";
import LoginRoundedIcon from "@mui/icons-material/LoginRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import { PageUrls } from "@/lib/pages";
import { websiteMenuBadgesService } from "@/services/websiteMenuBadgesService";
import { contactService } from "@/services/contactService";
import { blogCommentService } from "@/services/blogCommentService";
import type { Contact } from "@/types/contact";
import type { BlogCommentAdmin } from "@/types/blog";
import { ApiError } from "@/lib/api-client";
import { useThemeMode } from "@/contexts/ThemeContext";
import { useAuth } from "@/contexts/AuthContext";
import { DARK_MODE } from "@/lib/dark-mode-colors";
import { StatCard } from "@/components/common/StatCard";
import { formatBlogDate, formatBlogDateTime } from "@/lib/blog-utils";

const getSectionCardSx = (isDarkMode: boolean) => ({
  boxShadow: "none",
  borderRadius: "7px",
  border: "1px solid",
  borderColor: isDarkMode ? DARK_MODE.border : "divider",
  overflow: "hidden" as const,
  ...(isDarkMode && { bgcolor: DARK_MODE.cardBg }),
});

export default function AdminDashboardContent() {
  const locale = useLocale();
  const t = useTranslations("common.dashboard");
  const { user } = useAuth();
  const { isDarkMode } = useThemeMode();
  const [badges, setBadges] = useState<{ contact_form: number; blog_comments: number } | null>(null);
  const [unreadContacts, setUnreadContacts] = useState<Contact[]>([]);
  const [pendingComments, setPendingComments] = useState<BlogCommentAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [badgesRes, contactsRes, commentsRes] = await Promise.all([
        websiteMenuBadgesService.getMenuBadges(locale),
        contactService.list(locale, { status: "unread", per_page: 5, page: 1 }),
        blogCommentService.listAdmin(locale, { status: "pending", per_page: 5, page: 1 }),
      ]);
      setBadges(badgesRes ?? { contact_form: 0, blog_comments: 0 });
      setUnreadContacts(contactsRes?.data?.data ?? []);
      setPendingComments((commentsRes?.data?.data ?? []) as BlogCommentAdmin[]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("errors.loadDashboard"));
    } finally {
      setLoading(false);
    }
  }, [locale, t]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  if (loading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: 280 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return (
      <Card
        sx={{
          boxShadow: isDarkMode ? "0 2px 12px rgba(0,0,0,0.24)" : "0 2px 12px rgba(0,0,0,0.06)",
          borderRadius: 2,
          border: "1px solid",
          borderColor: isDarkMode ? DARK_MODE.border : "divider",
          overflow: "hidden",
          p: 2,
          bgcolor: isDarkMode ? DARK_MODE.cardBg : undefined,
        }}
      >
        <Typography color="error">{error}</Typography>
        <Button onClick={fetchData} size="small" sx={{ mt: 1 }}>
          {t("actions.retry")}
        </Button>
      </Card>
    );
  }

  const pendingContacts = badges?.contact_form ?? 0;
  const pendingCommentsCount = badges?.blog_comments ?? 0;

  const cardBorder = isDarkMode ? DARK_MODE.border : "divider";

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <Typography variant="h5" sx={{ fontWeight: 700, color: "text.primary" }}>
        {t("title")}
      </Typography>

      {/* Your session — last login from /me */}
      <Card sx={getSectionCardSx(isDarkMode)}>
        <Box
          sx={{
            px: 2,
            py: 1.5,
            borderBottom: "1px solid",
            borderColor: cardBorder,
            display: "flex",
            alignItems: "center",
            gap: 1,
          }}
        >
          <LoginRoundedIcon sx={{ color: "primary.main", fontSize: 20 }} />
          <Typography variant="subtitle1" fontWeight={600}>
            {t("session.title")}
          </Typography>
        </Box>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
            gap: 2,
            p: 2,
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
            <Box
              sx={{
                width: 40,
                height: 40,
                borderRadius: 1,
                bgcolor: "primary.main",
                color: "primary.contrastText",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <LoginRoundedIcon sx={{ fontSize: 22 }} />
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ textTransform: "uppercase", letterSpacing: "0.05em" }}>
                {t("session.lastLogin")}
              </Typography>
              <Typography variant="body1" fontWeight={600}>
                {formatBlogDateTime(user?.last_login_at ?? null, locale) || "—"}
              </Typography>
            </Box>
          </Box>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
            <Box
              sx={{
                width: 40,
                height: 40,
                borderRadius: 1,
                bgcolor: "warning.main",
                color: "warning.contrastText",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <WarningAmberRoundedIcon sx={{ fontSize: 22 }} />
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ textTransform: "uppercase", letterSpacing: "0.05em" }}>
                {t("session.lastFailedLogin")}
              </Typography>
              <Typography variant="body1" fontWeight={600}>
                {formatBlogDateTime(user?.last_failed_login_at ?? null, locale) || "—"}
              </Typography>
            </Box>
          </Box>
        </Box>
      </Card>

      <Box>
        <Typography variant="subtitle2" sx={{ color: "text.secondary", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.08em", mb: 2 }}>
          {t("overview.title")}
        </Typography>
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2 }}>
          <Box
            sx={{
              flex: 1,
              minWidth: 140,
              "& a": {
                display: "block",
                height: "100%",
                borderRadius: 2,
                overflow: "hidden",
                boxShadow: isDarkMode ? "0 2px 12px rgba(0,0,0,0.24)" : "0 2px 12px rgba(0,0,0,0.06)",
                transition: "transform 0.2s ease, box-shadow 0.2s ease",
                "&:hover": {
                  transform: "translateY(-2px)",
                  boxShadow: isDarkMode ? "0 8px 24px rgba(0,0,0,0.35)" : "0 8px 24px rgba(0,0,0,0.1)",
                },
              },
            }}
          >
            <StatCard
              label={t("overview.pendingContactForms")}
              value={pendingContacts}
              href={PageUrls.WebsiteDashboard.ContactForms}
              icon={<ContactMailOutlinedIcon sx={{ fontSize: 28 }} />}
            />
          </Box>
          <Box
            sx={{
              flex: 1,
              minWidth: 140,
              "& a": {
                display: "block",
                height: "100%",
                borderRadius: 2,
                overflow: "hidden",
                boxShadow: isDarkMode ? "0 2px 12px rgba(0,0,0,0.24)" : "0 2px 12px rgba(0,0,0,0.06)",
                transition: "transform 0.2s ease, box-shadow 0.2s ease",
                "&:hover": {
                  transform: "translateY(-2px)",
                  boxShadow: isDarkMode ? "0 8px 24px rgba(0,0,0,0.35)" : "0 8px 24px rgba(0,0,0,0.1)",
                },
              },
            }}
          >
            <StatCard
              label={t("overview.pendingComments")}
              value={pendingCommentsCount}
              href={PageUrls.WebsiteDashboard.BlogComments}
              icon={<ChatBubbleOutlineOutlinedIcon sx={{ fontSize: 28 }} />}
            />
          </Box>
        </Box>
      </Box>

      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, gap: 2 }}>
        <Card
          sx={{
            boxShadow: isDarkMode ? "0 2px 12px rgba(0,0,0,0.24)" : "0 2px 12px rgba(0,0,0,0.06)",
            borderRadius: 2,
            border: "1px solid",
            borderColor: isDarkMode ? DARK_MODE.border : "divider",
            overflow: "hidden",
            bgcolor: isDarkMode ? DARK_MODE.cardBg : undefined,
            transition: "box-shadow 0.2s ease",
            "&:hover": { boxShadow: isDarkMode ? "0 4px 20px rgba(0,0,0,0.3)" : "0 4px 20px rgba(0,0,0,0.08)" },
          }}
        >
          <Box
            sx={{
              px: 2,
              py: 1.75,
              borderBottom: "1px solid",
              borderColor: isDarkMode ? DARK_MODE.border : "divider",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              bgcolor: isDarkMode ? DARK_MODE.secondary : "action.hover",
            }}
          >
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <ContactMailOutlinedIcon sx={{ fontSize: 20, color: "primary.main" }} />
              <Typography variant="subtitle1" fontWeight={600}>
                {t("contacts.recentUnread")}
              </Typography>
            </Box>
            <Button component={Link} href={PageUrls.WebsiteDashboard.ContactForms} size="small" endIcon={<ArrowForwardOutlinedIcon />} sx={{ borderRadius: 1 }}>
              {t("actions.viewAll")}
            </Button>
          </Box>
          {unreadContacts.length === 0 ? (
            <Box sx={{ p: 3.5, textAlign: "center" }}>
              <Typography color="text.secondary" variant="body2">
                {t("contacts.noneUnread")}
              </Typography>
            </Box>
          ) : (
            <List dense disablePadding>
              {unreadContacts.map((c) => (
                <ListItem
                  key={c.id}
                  component={Link}
                  href={PageUrls.WebsiteDashboard.ContactEdit(c.id)}
                  sx={{
                    borderBottom: "1px solid",
                    borderColor: isDarkMode ? DARK_MODE.border : "divider",
                    "&:last-child": { borderBottom: "none" },
                    textDecoration: "none",
                    color: "inherit",
                    "&:hover": { bgcolor: isDarkMode ? DARK_MODE.secondary : "action.hover" },
                  }}
                >
                  <ListItemText
                    primary={
                      <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                        <Typography variant="body2" fontWeight={500}>
                          {c.name}
                        </Typography>
                        <Chip label={t("status.unread")} size="small" color="error" sx={{ height: 20, fontSize: "0.7rem" }} />
                      </Box>
                    }
                    secondary={
                      <Typography variant="caption" color="text.secondary" noWrap sx={{ maxWidth: 320 }}>
                        {(c.company_name || "—") + " · " + c.email}
                      </Typography>
                    }
                  />
                </ListItem>
              ))}
            </List>
          )}
        </Card>

        <Card
          sx={{
            boxShadow: isDarkMode ? "0 2px 12px rgba(0,0,0,0.24)" : "0 2px 12px rgba(0,0,0,0.06)",
            borderRadius: 2,
            border: "1px solid",
            borderColor: isDarkMode ? DARK_MODE.border : "divider",
            overflow: "hidden",
            bgcolor: isDarkMode ? DARK_MODE.cardBg : undefined,
            transition: "box-shadow 0.2s ease",
            "&:hover": { boxShadow: isDarkMode ? "0 4px 20px rgba(0,0,0,0.3)" : "0 4px 20px rgba(0,0,0,0.08)" },
          }}
        >
          <Box
            sx={{
              px: 2,
              py: 1.75,
              borderBottom: "1px solid",
              borderColor: isDarkMode ? DARK_MODE.border : "divider",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              bgcolor: isDarkMode ? DARK_MODE.secondary : "action.hover",
            }}
          >
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <ChatBubbleOutlineOutlinedIcon sx={{ fontSize: 20, color: "primary.main" }} />
              <Typography variant="subtitle1" fontWeight={600}>
                {t("comments.pending")}
              </Typography>
            </Box>
            <Button component={Link} href={PageUrls.WebsiteDashboard.BlogComments} size="small" endIcon={<ArrowForwardOutlinedIcon />} sx={{ borderRadius: 1 }}>
              {t("actions.moderateAll")}
            </Button>
          </Box>
          {pendingComments.length === 0 ? (
            <Box sx={{ p: 3.5, textAlign: "center" }}>
              <Typography color="text.secondary" variant="body2">
                {t("comments.nonePending")}
              </Typography>
            </Box>
          ) : (
            <List dense disablePadding>
              {pendingComments.map((comment) => (
                <ListItem
                  key={comment.id}
                  component={Link}
                  href={PageUrls.WebsiteDashboard.BlogCommentEdit(comment.id)}
                  sx={{
                    borderBottom: "1px solid",
                    borderColor: isDarkMode ? DARK_MODE.border : "divider",
                    "&:last-child": { borderBottom: "none" },
                    textDecoration: "none",
                    color: "inherit",
                    "&:hover": { bgcolor: isDarkMode ? DARK_MODE.secondary : "action.hover" },
                  }}
                >
                  <ListItemText
                    primary={
                      <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                        <Typography variant="body2" fontWeight={500}>
                          {comment.name} {comment.last_name}
                        </Typography>
                        <Chip label={t("status.pending")} size="small" color="warning" sx={{ height: 20, fontSize: "0.7rem" }} />
                      </Box>
                    }
                    secondary={
                      <>
                        <Typography variant="caption" color="text.secondary" component="span">
                          {comment.blog?.title ?? t("comments.postNumber", { id: comment.blog_id })} · {formatBlogDate(comment.created_at, locale)}
                        </Typography>
                      </>
                    }
                  />
                </ListItem>
              ))}
            </List>
          )}
        </Card>
      </Box>
    </Box>
  );
}
