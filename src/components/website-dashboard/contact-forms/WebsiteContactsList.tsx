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
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import { ScrollSafeSelect as Select } from "@/components/common/ScrollSafeSelect";
import MenuItem from "@mui/material/MenuItem";
import { Link } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import { contactService } from "@/services/contactService";
import type { Contact } from "@/types/contact";
import { ApiError } from "@/lib/api-client";
import { useLocale, useTranslations } from "next-intl";
import { formatBlogDate } from "@/lib/blog-utils";
import SearchIcon from "@mui/icons-material/Search";
import ContactMailOutlinedIcon from "@mui/icons-material/ContactMailOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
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
        <Typography sx={{ fontSize: "1.25rem", fontWeight: 700, color: "text.primary", lineHeight: 1.2 }}>
          {value}
        </Typography>
        <Typography sx={{ fontSize: "0.7rem", color: "text.disabled", fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.06em" }}>
          {label}
        </Typography>
      </Box>
    </Box>
  );
}

function contactStatus(contact: Contact): "unread" | "read" | "replied" {
  if (contact.replied_at) return "replied";
  if (contact.read_at) return "read";
  return "unread";
}

function StatusChip({ status }: { status: "unread" | "read" | "replied" }) {
  const t = useTranslations("common.dashboard");
  const config = {
    unread: { label: t("contactForms.status.unread"), bg: "rgba(239, 68, 68, 0.1)", color: "#dc2626" },
    read: { label: t("contactForms.status.read"), bg: "rgba(107, 114, 128, 0.1)", color: "#6b7280" },
    replied: { label: t("contactForms.status.replied"), bg: "rgba(5, 150, 105, 0.1)", color: "#059669" },
  }[status];
  return (
    <Box
      sx={{
        display: "inline-flex",
        alignItems: "center",
        px: 1.25,
        py: 0.35,
        borderRadius: 5,
        bgcolor: config.bg,
      }}
    >
      <Typography sx={{ fontSize: "0.7rem", fontWeight: 700, color: config.color, letterSpacing: "0.03em" }}>
        {config.label}
      </Typography>
    </Box>
  );
}

export default function WebsiteContactsList() {
  const locale = useLocale();
  const t = useTranslations("common.dashboard");
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(15);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"unread" | "read" | "replied" | "">("");

  const fetchContacts = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await contactService.list(locale, {
        per_page: rowsPerPage,
        page: page + 1,
        search: debouncedSearch || undefined,
        status: statusFilter || undefined,
      });
      setContacts(response.data.data);
      setTotal(response.data.total);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("contactForms.errors.load"));
      setContacts([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchContacts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, rowsPerPage, debouncedSearch, statusFilter, locale]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setPage(0);
    }, 400);
    return () => clearTimeout(t);
  }, [searchQuery]);

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap" }}>
        <StatCard
          label={t("common.total")}
          value={loading && total === 0 ? "—" : total}
          icon={<ContactMailOutlinedIcon sx={{ fontSize: "1.35rem" }} />}
        />
      </Box>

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
        <Box
          sx={{
            px: { xs: 2, sm: 2.5 },
            py: 2,
            display: "flex",
            alignItems: "center",
            gap: 2,
            flexWrap: "wrap",
            borderBottom: "1px solid",
            borderColor: "divider",
          }}
        >
          <TextField
            placeholder={t("contactForms.searchPlaceholder")}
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
          <FormControl size="small" sx={{ minWidth: 140 }}>
            <InputLabel id="contact-status-label">{t("common.status")}</InputLabel>
            <Select
              labelId="contact-status-label"
              label={t("common.status")}
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as "" | "unread" | "read" | "replied");
                setPage(0);
              }}
              sx={{ borderRadius: 1.5, fontSize: "0.875rem" }}
            >
              <MenuItem value="">{t("common.all")}</MenuItem>
              <MenuItem value="unread">{t("contactForms.status.unread")}</MenuItem>
              <MenuItem value="read">{t("contactForms.status.read")}</MenuItem>
              <MenuItem value="replied">{t("contactForms.status.replied")}</MenuItem>
            </Select>
          </FormControl>
          {debouncedSearch && (
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              {t("common.searchResults", { count: total, query: debouncedSearch })}
            </Typography>
          )}
        </Box>

        {error && (
          <Alert severity="error" sx={{ mx: 2.5, mt: 2, borderRadius: 1.5 }} onClose={() => setError(null)}>
            {error}
          </Alert>
        )}

        <TableContainer>
          <Table sx={{ minWidth: 600 }}>
            <TableHead>
              <TableRow className="wd-table-head-row">
                {[
                  t("common.name"),
                  t("common.email"),
                  t("common.company"),
                  t("contactForms.message"),
                  t("common.status"),
                  t("common.date"),
                  "",
                ].map((label, i) => (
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
                      ...(i === 6 && { width: 80, textAlign: "right" }),
                    }}
                  >
                    {label}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                Array.from({ length: Math.min(rowsPerPage, 5) }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell sx={{ py: "8px", px: { xs: 2, sm: 2.5 } }}>
                      <Skeleton width="70%" height={18} />
                    </TableCell>
                    <TableCell sx={{ py: 1.75 }}><Skeleton width={120} /></TableCell>
                    <TableCell sx={{ py: 1.75 }}><Skeleton width={80} /></TableCell>
                    <TableCell sx={{ py: 1.75 }}><Skeleton width="60%" /></TableCell>
                    <TableCell sx={{ py: 1.75 }}><Skeleton width={70} height={22} sx={{ borderRadius: 5 }} /></TableCell>
                    <TableCell sx={{ py: 1.75 }}><Skeleton width={80} /></TableCell>
                    <TableCell sx={{ py: 1.75 }} />
                  </TableRow>
                ))
              ) : contacts.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} sx={{ py: 8, textAlign: "center" }}>
                    <ContactMailOutlinedIcon sx={{ fontSize: "2.5rem", color: "text.disabled", mb: 1.5 }} />
                    <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500 }}>
                      {debouncedSearch || statusFilter
                        ? t("contactForms.emptyFilters")
                        : t("contactForms.empty")}
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                contacts.map((c) => (
                  <TableRow
                    key={c.id}
                    sx={{
                      "&:last-child td": { borderBottom: 0 },
                      "&:hover": { bgcolor: "action.hover" },
                      transition: "background 0.15s",
                    }}
                  >
                    <TableCell sx={{ py: "8px", px: { xs: 2, sm: 2.5 } }}>
                      <Typography sx={{ fontSize: "0.875rem", fontWeight: 500, color: "text.primary" }}>
                        {c.name}
                      </Typography>
                    </TableCell>
                    <TableCell sx={{ py: "8px", px: 2 }}>
                      <Typography sx={{ fontSize: "0.8125rem", color: "text.secondary" }}>
                        {c.email || c.phone_number || "—"}
                      </Typography>
                    </TableCell>
                    <TableCell sx={{ py: "8px", px: 2 }}>
                      <Typography sx={{ fontSize: "0.8125rem", color: "text.secondary" }}>{c.company_name || "—"}</Typography>
                    </TableCell>
                    <TableCell sx={{ py: "8px", px: 2, maxWidth: 200 }}>
                      <Typography
                        sx={{
                          fontSize: "0.8125rem",
                          color: "text.secondary",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                        title={c.body}
                      >
                        {c.body || "—"}
                      </Typography>
                    </TableCell>
                    <TableCell sx={{ py: "8px", px: 2 }}>
                      <StatusChip status={contactStatus(c)} />
                    </TableCell>
                    <TableCell sx={{ py: "8px", px: 2 }}>
                      <Typography sx={{ fontSize: "0.8125rem", color: "text.disabled", whiteSpace: "nowrap" }}>
                        {formatBlogDate(c.created_at, locale) || "—"}
                      </Typography>
                    </TableCell>
                    <TableCell sx={{ py: "8px", px: { xs: 2, sm: 2.5 }, textAlign: "right" }}>
                      <Tooltip title={t("common.view")}>
                        <IconButton
                          component={Link}
                          href={PageUrls.WebsiteDashboard.ContactEdit(c.id)}
                          size="small"
                          sx={{
                            borderRadius: 1,
                            color: "text.secondary",
                            "&:hover": { color: "primary.main", bgcolor: "action.hover" },
                          }}
                        >
                          <VisibilityOutlinedIcon sx={{ fontSize: "1rem" }} />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TablePagination
                  rowsPerPageOptions={[15, 25, 50, 100]}
                  colSpan={7}
                  count={total}
                  rowsPerPage={rowsPerPage}
                  page={page}
                  onPageChange={(_, newPage) => setPage(newPage)}
                  onRowsPerPageChange={(e) => {
                    setRowsPerPage(Math.min(parseInt(e.target.value, 10), 100));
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
                    "& .MuiTablePagination-displayedRows": { fontSize: "0.8125rem", color: "text.secondary" },
                    "& .MuiTablePagination-selectLabel": { fontSize: "0.8125rem", color: "text.secondary" },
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
