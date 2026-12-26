"use client";

import React, { useEffect, useState } from "react";
import Card from "@mui/material/Card";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableFooter from "@mui/material/TableFooter";
import TablePagination from "@mui/material/TablePagination";
import TableRow from "@mui/material/TableRow";
import TableHead from "@mui/material/TableHead";
import Paper from "@mui/material/Paper";
import IconButton from "@mui/material/IconButton";
import Button from "@mui/material/Button";
import Alert from "@mui/material/Alert";
import Snackbar from "@mui/material/Snackbar";
import CircularProgress from "@mui/material/CircularProgress";
import AddIcon from "@mui/icons-material/Add";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined";
import SearchIcon from "@mui/icons-material/Search";
import { Link } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import { useAuth } from "@/contexts/AuthContext";
import { RolesService } from "@/services/rolesService";
import type { RbacRole } from "@/types/rbac";
import { ApiError } from "@/lib/api-client";
import { useLocale, useTranslations } from "next-intl";
import DeleteConfirmDialog from "@/components/common/DeleteConfirmDialog";
import TableEmptyState from "@/components/common/TableEmptyState";
import SecurityOutlinedIcon from "@mui/icons-material/SecurityOutlined";

export default function RolesList() {
  const superAdmin = useAuth().user?.roles?.some(role => role.name === "super-admin");
  const locale = useLocale();
  const t = useTranslations("common.dashboard");
  const [roles, setRoles] = useState<RbacRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [total, setTotal] = useState(0);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedRole, setSelectedRole] = useState<RbacRole | null>(null);
  const [notification, setNotification] = useState<{
    open: boolean;
    message: string;
    severity: "success" | "error";
  }>({ open: false, message: "", severity: "success" });

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery), 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await RolesService.list(locale, {
          page: page + 1,
          per_page: rowsPerPage,
          search: debouncedSearch || undefined,
        });
        if (cancelled) return;
        setRoles(res.data.data);
        setTotal(res.data.total);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : t("roles.errors.load"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [locale, page, rowsPerPage, debouncedSearch, t]);

  const showNotification = (message: string, severity: "success" | "error") => {
    setNotification({ open: true, message, severity });
  };

  const confirmDelete = async () => {
    if (!selectedRole) return;
    try {
      await RolesService.delete(locale, selectedRole.id);
      setRoles((prev) => prev.filter((r) => r.id !== selectedRole.id));
      setTotal((prev) => prev - 1);
      showNotification(t("roles.deleted"), "success");
      setDeleteDialogOpen(false);
      setSelectedRole(null);
    } catch (err) {
      showNotification(err instanceof ApiError ? err.message : t("roles.errors.delete"), "error");
    }
  };

  return (
    <>
      <Card sx={{ boxShadow: "none", borderRadius: "7px", mb: "25px", padding: { xs: "18px", sm: "20px", lg: "25px" } }} className="rmui-card">
        <Typography color="text.secondary" sx={{ mb: 2, fontSize: "0.9rem" }}>
          {t("roles.pageDescription")}
        </Typography>
        <Box sx={{ display: { xs: "block", sm: "flex" }, alignItems: "center", justifyContent: "space-between", mb: "25px" }}>
          <Box component="form" className="t-search-form" sx={{ width: "265px" }}>
            <SearchIcon className="t-search-form__icon" sx={{ fontSize: "1.25rem", color: "text.secondary" }} />
            <input
              type="text"
              className="t-input"
              placeholder={t("roles.search")}
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(0);
              }}
            />
          </Box>
          {superAdmin && <Link href={PageUrls.WebsiteDashboard.AddRole}>
            <Button
              variant="outlined"
              startIcon={<AddIcon sx={{ position: "relative", top: "-1px" }} />}
              sx={{ textTransform: "capitalize", borderRadius: "7px", fontWeight: 500, fontSize: "13px", padding: "6px 13px" }}
              color="primary"
            >
              {t("roles.add")}
            </Button>
          </Link>}
        </Box>

        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        <TableContainer component={Paper} sx={{ boxShadow: "none", borderRadius: 0 }} className="rmui-table">
          <Table sx={{ minWidth: 700 }} aria-label={t("roles.tableLabel")}>
            <TableHead>
              <TableRow className="wd-table-head-row">
                <TableCell sx={{ fontWeight: 500, padding: "10px 20px", fontSize: "14px" }} className="border-bottom">
                  {t("roles.displayName")}
                </TableCell>
                <TableCell sx={{ fontWeight: 500, padding: "10px 20px", fontSize: "14px" }} className="border-bottom">
                  {t("roles.description")}
                </TableCell>
                <TableCell sx={{ fontWeight: 500, padding: "10px 20px", fontSize: "14px" }} className="border-bottom">
                  {t("roles.permissionsCount")}
                </TableCell>
                <TableCell sx={{ fontWeight: 500, padding: "10px 20px", fontSize: "14px", width: 90 }} className="border-bottom">
                  {t("common.action")}
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={4} sx={{ textAlign: "center", py: 4 }}>
                    <CircularProgress />
                  </TableCell>
                </TableRow>
              ) : roles.length === 0 ? (
                <TableEmptyState
                  colSpan={4}
                  icon={<SecurityOutlinedIcon />}
                  message={t("roles.empty")}
                />
              ) : (
                roles.map((role) => (
                  <TableRow key={role.id}>
                    <TableCell sx={{ padding: "12px 20px" }} className="border-bottom">
                      <Typography sx={{ fontWeight: 500 }}>{role.display_name}</Typography>
                      <Typography variant="caption" color="text.disabled" sx={{ fontFamily: "monospace" }}>
                        {role.name}
                      </Typography>
                    </TableCell>
                    <TableCell sx={{ padding: "12px 20px", maxWidth: 360 }} className="border-bottom">
                      <Typography variant="body2" color="text.secondary" sx={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                        {role.description || "—"}
                      </Typography>
                    </TableCell>
                    <TableCell sx={{ padding: "12px 20px" }} className="border-bottom">
                      {role.permissions_count ?? role.permission_ids?.length ?? 0}
                    </TableCell>
                    <TableCell sx={{ padding: "8px 20px" }} className="border-bottom">
                      {superAdmin && role.name !== "super-admin" && <Link href={PageUrls.WebsiteDashboard.EditRole(role.id)}>
                        <IconButton aria-label={t("common.edit")} color="primary" size="small">
                          <EditOutlinedIcon sx={{ fontSize: "16px" }} />
                        </IconButton>
                      </Link>}
                      {superAdmin && role.name !== "super-admin" && (
                        <IconButton
                          aria-label={t("common.delete")}
                          color="error"
                          size="small"
                          onClick={() => {
                            setSelectedRole(role);
                            setDeleteDialogOpen(true);
                          }}
                        >
                          <DeleteOutlinedIcon sx={{ fontSize: "16px" }} />
                        </IconButton>
                      )}
                    </TableCell>
                  </TableRow>
                ))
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
                  labelRowsPerPage={t("common.rowsPerPage")}
                  sx={{ border: "none" }}
                />
              </TableRow>
            </TableFooter>
          </Table>
        </TableContainer>
      </Card>

      <DeleteConfirmDialog
        open={deleteDialogOpen}
        onClose={() => {
          setDeleteDialogOpen(false);
          setSelectedRole(null);
        }}
        onConfirm={confirmDelete}
        title={t("roles.deleteTitle")}
        message={t("roles.deleteMessage")}
        itemName={selectedRole?.display_name ?? ""}
      />

      <Snackbar open={notification.open} autoHideDuration={6000} onClose={() => setNotification((p) => ({ ...p, open: false }))} anchorOrigin={{ vertical: "bottom", horizontal: "right" }}>
        <Alert onClose={() => setNotification((p) => ({ ...p, open: false }))} severity={notification.severity} sx={{ width: "100%" }}>
          {notification.message}
        </Alert>
      </Snackbar>
    </>
  );
}
