"use client";

import React, { useState, useEffect } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import InputAdornment from "@mui/material/InputAdornment";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableFooter from "@mui/material/TableFooter";
import TablePagination from "@mui/material/TablePagination";
import TableRow from "@mui/material/TableRow";
import TableHead from "@mui/material/TableHead";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Skeleton from "@mui/material/Skeleton";
import Alert from "@mui/material/Alert";
import { Link } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import { pageService } from "@/services/pageService";
import type { Page } from "@/types/page";
import { ApiError } from "@/lib/api-client";
import { useLocale, useTranslations } from "next-intl";
import { formatBlogDate } from "@/lib/blog-utils";
import SearchIcon from "@mui/icons-material/Search";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import KeyboardArrowLeft from "@mui/icons-material/KeyboardArrowLeft";
import KeyboardArrowRight from "@mui/icons-material/KeyboardArrowRight";
import { useTheme } from "@mui/material/styles";

function PaginationActions({
  count,
  page,
  rowsPerPage,
  onPageChange,
}: {
  count: number;
  page: number;
  rowsPerPage: number;
  onPageChange: (e: React.MouseEvent<HTMLButtonElement>, p: number) => void;
}) {
  const theme = useTheme();
  return (
    <Box sx={{ display: "flex", gap: 0.5, px: 1 }}>
      <IconButton
        onClick={(e) => onPageChange(e, page - 1)}
        disabled={page === 0}
        size="small"
        sx={{ borderRadius: 1 }}
      >
        {theme.direction === "rtl" ? (
          <KeyboardArrowRight fontSize="small" />
        ) : (
          <KeyboardArrowLeft fontSize="small" />
        )}
      </IconButton>
      <IconButton
        onClick={(e) => onPageChange(e, page + 1)}
        disabled={page >= Math.ceil(count / rowsPerPage) - 1}
        size="small"
        sx={{ borderRadius: 1 }}
      >
        {theme.direction === "rtl" ? (
          <KeyboardArrowLeft fontSize="small" />
        ) : (
          <KeyboardArrowRight fontSize="small" />
        )}
      </IconButton>
    </Box>
  );
}

function StatCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: number | string;
  icon: React.ReactNode;
}) {
  return (
    <Box
      className="wd-card"
      sx={{
        flex: 1,
        minWidth: 100,
        display: "flex",
        alignItems: "center",
        gap: 1.5,
        px: 2.5,
        py: 2,
        bgcolor: "background.paper",
        border: "1px solid",
        borderColor: "divider",
        borderRadius: 2,
      }}
    >
      <Box sx={{ color: "text.disabled", display: "flex", alignItems: "center" }}>{icon}</Box>
      <Box>
        <Typography
          sx={{
            fontSize: "1.25rem",
            fontWeight: 700,
            color: "text.primary",
            lineHeight: 1.2,
          }}
        >
          {value}
        </Typography>
        <Typography
          sx={{
            fontSize: "0.7rem",
            color: "text.disabled",
            fontWeight: 500,
            textTransform: "uppercase",
            letterSpacing: "0.06em",
          }}
        >
          {label}
        </Typography>
      </Box>
    </Box>
  );
}

/** Public URL for a page slug (legacy helper; no public CMS pages remain). */
function getPublicPageUrl(_slug: string): string | null {
  return null;
}

export default function WebsitePagesList() {
  const locale = useLocale();
  const t = useTranslations("common.dashboard");
  const [pages, setPages] = useState<Page[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const fetchPages = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await pageService.list(locale, {
        per_page: rowsPerPage,
        page: page + 1,
        search: debouncedSearch || undefined,
      });
      const data = response.data.data;
      setPages(data);
      setTotal(response.data.total);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("pages.errors.load"));
      setPages([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPages();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, rowsPerPage, debouncedSearch, locale]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setPage(0);
    }, 400);
    return () => clearTimeout(t);
  }, [searchQuery]);

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
      {/* Stats row */}
      <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap" }}>
        <StatCard
          label={t("common.total")}
          value={loading && total === 0 ? "—" : total}
          icon={<DescriptionOutlinedIcon sx={{ fontSize: "1.35rem" }} />}
        />
      </Box>

      {/* Main card */}
      <Box
        className="wd-card"
        sx={{
          bgcolor: "background.paper",
          border: "1px solid",
          borderColor: "divider",
          borderRadius: 2,
          overflow: "hidden",
        }}
      >
        {/* Toolbar */}
        <Box
          sx={{
            px: { xs: 2, sm: 2.5 },
            py: 2,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 2,
            flexWrap: "wrap",
            borderBottom: "1px solid",
            borderColor: "divider",
          }}
        >
          <TextField
            placeholder={t("pages.searchPlaceholder")}
            size="small"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            sx={{
              width: 260,
              "& .MuiOutlinedInput-root": {
                borderRadius: 1.5,
                fontSize: "0.875rem",
                "& fieldset": { borderColor: "divider" },
                "&:hover fieldset": { borderColor: "text.disabled" },
              },
            }}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon sx={{ fontSize: "1.1rem", color: "text.disabled" }} />
                  </InputAdornment>
                ),
              },
            }}
          />
          {debouncedSearch && (
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              {t("common.searchResults", { count: total, query: debouncedSearch })}
            </Typography>
          )}
        </Box>

        {error && (
          <Alert
            severity="error"
            sx={{ mx: 2.5, mt: 2, borderRadius: 1.5 }}
            onClose={() => setError(null)}
          >
            {error}
          </Alert>
        )}

        {/* Table */}
        <TableContainer>
          <Table sx={{ minWidth: 600 }}>
            <TableHead>
              <TableRow className="wd-table-head-row">
                {[t("pages.columns.title"), t("common.slug"), t("pages.columns.modified"), ""].map((label, i) => (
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
                      ...(i === 3 && { width: 80, textAlign: "right" }),
                    }}
                  >
                    {label}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                Array.from({ length: rowsPerPage > 5 ? 5 : rowsPerPage }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell sx={{ py: "8px", px: { xs: 2, sm: 2.5 } }}>
                      <Skeleton width="70%" height={18} />
                    </TableCell>
                    <TableCell sx={{ py: 1.75 }}>
                      <Skeleton width={80} />
                    </TableCell>
                    <TableCell sx={{ py: 1.75 }}>
                      <Skeleton width={80} />
                    </TableCell>
                    <TableCell sx={{ py: 1.75 }} />
                  </TableRow>
                ))
              ) : pages.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} sx={{ py: 8, textAlign: "center" }}>
                    <DescriptionOutlinedIcon
                      sx={{ fontSize: "2.5rem", color: "text.disabled", mb: 1.5 }}
                    />
                    <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500 }}>
                      {debouncedSearch
                        ? t("pages.emptySearch", { query: debouncedSearch })
                        : t("pages.empty")}
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                pages.map((p) => {
                  const viewUrl = getPublicPageUrl(p.slug);
                  return (
                    <TableRow
                      key={p.id}
                      sx={{
                        "&:last-child td": { borderBottom: 0 },
                        "&:hover": { bgcolor: "action.hover" },
                        transition: "background 0.15s",
                      }}
                    >
                      <TableCell sx={{ py: "8px", px: { xs: 2, sm: 2.5 }, maxWidth: 280 }}>
                        <Typography
                          component={Link}
                          href={PageUrls.WebsiteDashboard.PageEdit(p.id)}
                          sx={{
                            fontSize: "0.875rem",
                            fontWeight: 500,
                            color: "text.primary",
                            textDecoration: "none",
                            display: "block",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                            "&:hover": { color: "primary.main" },
                            transition: "color 0.15s",
                          }}
                          title={p.title}
                        >
                          {p.title}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ py: "8px", px: 2 }}>
                        <Typography
                          variant="body2"
                          sx={{
                            fontSize: "0.8125rem",
                            color: "text.secondary",
                            fontFamily: "monospace",
                          }}
                        >
                          {p.slug}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ py: "8px", px: 2 }}>
                        <Typography
                          variant="body2"
                          sx={{
                            fontSize: "0.8125rem",
                            color: "text.disabled",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {formatBlogDate(p.updated_at, locale) || "—"}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ py: "8px", px: { xs: 2, sm: 2.5 }, textAlign: "right" }}>
                        <Box sx={{ display: "flex", gap: 0.5, justifyContent: "flex-end" }}>
                          <Tooltip title={t("common.edit")}>
                            <IconButton
                              component={Link}
                              href={PageUrls.WebsiteDashboard.PageEdit(p.id)}
                              size="small"
                              sx={{
                                borderRadius: 1,
                                color: "text.secondary",
                                "&:hover": { color: "primary.main", bgcolor: "action.hover" },
                              }}
                            >
                              <EditOutlinedIcon sx={{ fontSize: "1rem" }} />
                            </IconButton>
                          </Tooltip>
                          {viewUrl && (
                            <Tooltip title={t("common.viewOnSite")}>
                              <IconButton
                                component={Link}
                                href={viewUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                size="small"
                                sx={{
                                  borderRadius: 1,
                                  color: "text.secondary",
                                  "&:hover": { color: "primary.main", bgcolor: "action.hover" },
                                }}
                              >
                                <OpenInNewIcon sx={{ fontSize: "1rem" }} />
                              </IconButton>
                            </Tooltip>
                          )}
                        </Box>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TablePagination
                  rowsPerPageOptions={[5, 10, 25]}
                  colSpan={4}
                  count={total}
                  rowsPerPage={rowsPerPage}
                  page={page}
                  onPageChange={(_, newPage) => setPage(newPage)}
                  onRowsPerPageChange={(e) => {
                    setRowsPerPage(parseInt(e.target.value, 10));
                    setPage(0);
                  }}
                  ActionsComponent={PaginationActions}
                  labelRowsPerPage={t("common.rowsPerPage")}
                  labelDisplayedRows={({ from, to, count }) =>
                    t("common.paginationDisplayed", {
                      from,
                      to,
                      count: count === -1 ? t("common.moreThan", { count: to }) : count,
                    })
                  }
                  sx={{
                    borderTop: "1px solid",
                    borderColor: "divider",
                    "& .MuiTablePagination-select": { fontSize: "0.8125rem" },
                    "& .MuiTablePagination-displayedRows": {
                      fontSize: "0.8125rem",
                      color: "text.secondary",
                    },
                    "& .MuiTablePagination-selectLabel": {
                      fontSize: "0.8125rem",
                      color: "text.secondary",
                    },
                  }}
                />
              </TableRow>
            </TableFooter>
          </Table>
        </TableContainer>
      </Box>
    </Box>
  );
}
