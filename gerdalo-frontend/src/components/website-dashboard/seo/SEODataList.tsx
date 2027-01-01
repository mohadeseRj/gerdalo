"use client";

import React, { useState, useEffect } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Skeleton from "@mui/material/Skeleton";
import Alert from "@mui/material/Alert";
import Chip from "@mui/material/Chip";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import CancelIcon from "@mui/icons-material/Cancel";
import { useLocale, useTranslations } from "next-intl";
import { seoAdminService } from "@/services/seoAdminService";
import { ApiError } from "@/lib/api-client";
import type { SEOStaticPage, SEOPattern } from "@/types/seo";
import { SEODataModal } from "./SEODataModal";
import TableEmptyState from "@/components/common/TableEmptyState";
import SearchOffOutlinedIcon from "@mui/icons-material/SearchOffOutlined";

type RowItem =
  | { type: "static"; slug: string; label: string; page: SEOStaticPage }
  | { type: "pattern"; patternType: "blog_category" | "blog_post"; label: string; pattern: SEOPattern };

function slugToLabel(slug: string): string {
  return slug
    .split("-")
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join(" ");
}

export default function SEODataList() {
  const interfaceText = useTranslations("panel.interfaceLabels");
  const locale = useLocale();
  const t = useTranslations("common.dashboard");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<RowItem[]>([]);
  const [modalMode, setModalMode] = useState<Parameters<typeof SEODataModal>[0]["mode"]>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [pagesRes, patternsRes] = await Promise.all([
        seoAdminService.listPages(locale),
        seoAdminService.listPatterns(locale),
      ]);
      const staticRows: RowItem[] = (pagesRes.pages ?? []).map((page) => ({
        type: "static",
        slug: page.slug,
        label: slugToLabel(page.slug),
        page,
      }));
      const patternRows: RowItem[] = (patternsRes.patterns ?? []).map((pattern) => ({
        type: "pattern",
        patternType: pattern.type,
        label: pattern.type === "blog_category" ? t("seo.data.blogCategory") : t("seo.data.blogPost"),
        pattern,
      }));
      setRows([...staticRows, ...patternRows]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("errors.loadSeoData"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [locale, t]);

  const handleRowClick = (item: RowItem) => {
    if (item.type === "static") {
      setModalMode({ type: "static", slug: item.slug });
    } else {
      setModalMode({ type: "pattern", patternType: item.patternType });
    }
    setModalOpen(true);
  };

  const handleModalClose = () => {
    setModalOpen(false);
    setModalMode(null);
  };

  if (loading) {
    return (
      <Box
        className="wd-card"
        sx={{
          bgcolor: "background.paper",
          border: "1px solid",
          borderColor: "divider",
          borderRadius: 2,
          overflow: "hidden",
        }}>
        <Box sx={{ px: { xs: 2, sm: 2.5 }, py: 2, borderBottom: "1px solid", borderColor: "divider" }}>
          <Skeleton width={120} height={28} />
        </Box>
        <TableContainer>
          <Table sx={{ minWidth: 600 }}>
            <TableHead>
              <TableRow className="wd-table-head-row">
                {[t("seo.data.page"), t("seo.fields.title"), t("seo.data.index"), t("seo.settings.sitename")].map((label, i) => (
                  <TableCell
                    key={i}
                    sx={{
                      fontSize: "0.7rem",
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: "0.07em",
                      color: "text.secondary",
                      py: 1.25,
                      px: { xs: 2, sm: 2.5 },
                      borderBottom: "1px solid",
                      borderColor: "divider",
                    }}>
                    {label}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell sx={{ py: "8px", px: { xs: 2, sm: 2.5 } }}>
                    <Skeleton width="60%" height={18} />
                  </TableCell>
                  <TableCell sx={{ py: "8px" }}><Skeleton width="70%" height={18} /></TableCell>
                  <TableCell sx={{ py: "8px" }}><Skeleton width={40} height={18} /></TableCell>
                  <TableCell sx={{ py: "8px" }}><Skeleton width={40} height={18} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Box>
    );
  }

  if (error) {
    return (
      <Alert severity="error" sx={{ borderRadius: 2 }} onClose={() => setError(null)}>
        {error}
      </Alert>
    );
  }

  return (
    <>
      <Box
        className="wd-card"
        sx={{
          bgcolor: "background.paper",
          border: "1px solid",
          borderColor: "divider",
          borderRadius: 2,
          overflow: "hidden",
        }}>
        <TableContainer>
          <Table sx={{ minWidth: 600 }}>
            <TableHead>
              <TableRow className="wd-table-head-row">
                {[t("seo.data.page"), t("seo.fields.title"), t("seo.data.index"), t("seo.settings.sitename")].map((label, i) => (
                  <TableCell
                    key={i}
                    sx={{
                      fontSize: "0.7rem",
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: "0.07em",
                      color: "text.secondary",
                      py: 1.25,
                      px: { xs: 2, sm: 2.5 },
                      borderBottom: "1px solid",
                      borderColor: "divider",
                    }}>
                    {label}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.length === 0 ? (
                <TableEmptyState
                  colSpan={4}
                  icon={<SearchOffOutlinedIcon />}
                  message={t("seo.data.noneFound")}
                />
              ) : (
                rows.map((item) => {
                  const title = item.type === "static" ? item.page.seo_title : item.pattern.seo_title_pattern;
                  const isIndexable = item.type === "static" ? item.page.is_indexable : item.pattern.is_indexable;
                  const includeSitename = item.type === "static" ? item.page.include_sitename : item.pattern.include_sitename;
                  return (
                    <TableRow
                      key={item.type === "static" ? item.slug : item.patternType}
                      onClick={() => handleRowClick(item)}
                      sx={{
                        cursor: "pointer",
                        "&:last-child td": { borderBottom: 0 },
                        "&:hover": { bgcolor: "action.hover" },
                        transition: "background 0.15s",
                      }}>
                      <TableCell sx={{ py: "8px", px: { xs: 2, sm: 2.5 } }}>
                        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                          <Typography sx={{ fontSize: "0.875rem", fontWeight: 500, color: "text.primary" }}>
                            {item.label}
                          </Typography>
                          {item.type === "pattern" && (
                            <Chip label={interfaceText("titleToken")} size="small" sx={{ fontSize: "0.65rem", height: 20 }} />
                          )}
                        </Box>
                      </TableCell>
                      <TableCell sx={{ py: "8px", px: 2, maxWidth: 320 }}>
                        <Typography
                          sx={{
                            fontSize: "0.8125rem",
                            color: "text.secondary",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}>
                          {title || "—"}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ py: "8px", px: 2 }}>
                        {isIndexable ? (
                          <CheckCircleIcon sx={{ fontSize: 20, color: "success.main" }} aria-label={t("common.yes")} />
                        ) : (
                          <CancelIcon sx={{ fontSize: 20, color: "error.main" }} aria-label={t("common.no")} />
                        )}
                      </TableCell>
                      <TableCell sx={{ py: "8px", px: 2 }}>
                        {includeSitename ? (
                          <CheckCircleIcon sx={{ fontSize: 20, color: "success.main" }} aria-label={t("common.yes")} />
                        ) : (
                          <CancelIcon sx={{ fontSize: 20, color: "error.main" }} aria-label={t("common.no")} />
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Box>

      <SEODataModal
        open={modalOpen}
        onClose={handleModalClose}
        mode={modalMode}
        locale={locale}
        onSaved={load}
      />
    </>
  );
}
