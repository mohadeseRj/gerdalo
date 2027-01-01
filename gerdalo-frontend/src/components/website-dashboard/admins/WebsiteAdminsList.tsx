"use client";
import { useSearchParams } from "next/navigation";

import React, { useState, useEffect } from "react";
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
import Paper from "@mui/material/Paper";
import IconButton from "@mui/material/IconButton";
import TableHead from "@mui/material/TableHead";
import Button from "@mui/material/Button";
import { useTheme } from "@mui/material/styles";
import KeyboardArrowLeft from "@mui/icons-material/KeyboardArrowLeft";
import KeyboardArrowRight from "@mui/icons-material/KeyboardArrowRight";
import AddIcon from "@mui/icons-material/Add";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined";
import SearchIcon from "@mui/icons-material/Search";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import { Link } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import { WebsiteAdminsService } from "@/services/websiteAdminsService";
import { RolesService } from "@/services/rolesService";
import type { WebsiteAdmin } from "@/types/websiteAdmin";
import { ApiError } from "@/lib/api-client";
import { useLocale, useTranslations } from "next-intl";
import ViewEditModal from "@/components/common/ViewEditModal";
import DeleteConfirmDialog from "@/components/common/DeleteConfirmDialog";
import TableEmptyState from "@/components/common/TableEmptyState";
import Alert from "@mui/material/Alert";
import Snackbar from "@mui/material/Snackbar";
import CircularProgress from "@mui/material/CircularProgress";
import type { UpdateWebsiteAdminRequest } from "@/types/websiteAdmin";
import { useAuth } from "@/contexts/AuthContext";
import PeopleOutlineOutlinedIcon from "@mui/icons-material/PeopleOutlineOutlined";

interface TablePaginationActionsProps {
  count: number;
  page: number;
  rowsPerPage: number;
  onPageChange: (event: React.MouseEvent<HTMLButtonElement>, newPage: number) => void;
}

function TablePaginationActions(props: TablePaginationActionsProps) {
  const theme = useTheme();
  const t = useTranslations("common.dashboard");
  const { count, page, rowsPerPage, onPageChange } = props;

  const handleBackButtonClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    onPageChange(event, page - 1);
  };

  const handleNextButtonClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    onPageChange(event, page + 1);
  };

  return (
    <Box sx={{ flexShrink: 0, display: "flex", gap: "10px", padding: "8px 20px" }}>
      <IconButton onClick={handleBackButtonClick} disabled={page === 0} aria-label={t("common.previousPage")} sx={{ borderRadius: "4px", padding: "6px" }} className="border">
        {theme.direction === "rtl" ? <KeyboardArrowRight /> : <KeyboardArrowLeft />}
      </IconButton>
      <IconButton
        onClick={handleNextButtonClick}
        disabled={page >= Math.ceil(count / rowsPerPage) - 1}
        aria-label={t("common.nextPage")}
        sx={{ borderRadius: "4px", padding: "6px" }}
        className="border">
        {theme.direction === "rtl" ? <KeyboardArrowLeft /> : <KeyboardArrowRight />}
      </IconButton>
    </Box>
  );
}

const tableColumns = [
  { key: "admin", label: "common.admin", minWidth: 200 },
  { key: "email", label: "common.email", minWidth: 200 },
  { key: "position", label: "common.position", minWidth: 140 },
  { key: "status", label: "common.status", minWidth: 100 },
  { key: "action", label: "common.action", width: 72, minWidth: 72 },
];

export default function WebsiteAdminsList() {
  const panelText = useTranslations("panel.websiteAdminsList");
  const initialQuery = useSearchParams().get("q") ?? "";
  const locale = useLocale();
  const t = useTranslations("common.dashboard");
  const { user: currentUser } = useAuth();
  const [roleOptions, setRoleOptions] = useState<{ value: number; label: string }[]>([]);
  const superAdmin = currentUser?.roles?.some(role => role.name === "super-admin");
  const websiteAdminModalFields = [
    ...(superAdmin ? [
      { key: "password", label: panelText("label"), type: "password" as const, section: "additional" as const },
      { key: "password_confirmation", label: t("common.confirmPassword"), type: "password" as const, section: "additional" as const },
    ] : []),
    { key: "first_name", label: t("common.firstName"), type: "text" as const, required: true, section: "basic" as const },
    { key: "last_name", label: t("common.lastName"), type: "text" as const, required: true, section: "basic" as const },
    { key: "email", label: t("common.email"), type: "email" as const, required: false, section: "contact" as const },
    { key: "phone", label: t("common.phone"), type: "tel" as const, required: true, section: "contact" as const },
    { key: "position", label: t("common.position"), type: "text" as const, section: "basic" as const },
    { key: "role_ids", label: t("admins.roles"), type: "multiselect" as const, section: "basic" as const, options: roleOptions, helperText: t("admins.rolesHelp") },
    { key: "is_active", label: t("common.active"), type: "switch" as const, section: "basic" as const, helperText: t("admins.activeHelp") },
    { key: "id", label: t("common.id"), type: "readonly" as const, section: "system" as const },
    { key: "created_at", label: t("common.createdAt"), type: "datetime" as const, section: "system" as const },
  ];
  const [admins, setAdmins] = useState<WebsiteAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [viewEditModalOpen, setViewEditModalOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedAdmin, setSelectedAdmin] = useState<WebsiteAdmin | null>(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [notification, setNotification] = useState<{ open: boolean; message: string; severity: "success" | "error" | "info" | "warning" }>({
    open: false,
    message: "",
    severity: "success",
  });

  const fetchAdmins = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await WebsiteAdminsService.list(locale, {
        per_page: rowsPerPage,
        page: page + 1,
        search: debouncedSearch || undefined,
      });
      setAdmins(response.data.data);
      setTotal(response.data.total);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : t("admins.errors.load");
      setError(msg);
      setNotification({ open: true, message: msg, severity: "error" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdmins();
  }, [page, rowsPerPage, debouncedSearch, locale]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await RolesService.list(locale, { per_page: 100 });
        if (cancelled) return;
        setRoleOptions(res.data.data.map((role) => ({ value: role.id, label: role.display_name })));
      } catch {
        // Role picker stays empty if list fails
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [locale]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setPage(0);
    }, 500);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const showNotification = (message: string, severity: "success" | "error" | "info" | "warning") => {
    setNotification({ open: true, message, severity });
  };

  const emptyRows = page > 0 ? Math.max(0, (1 + page) * rowsPerPage - total) : 0;

  const handleViewAdmin = async (admin: WebsiteAdmin) => {
    setSelectedAdmin(admin);
    setModalLoading(true);
    setViewEditModalOpen(true);
    try {
      const response = await WebsiteAdminsService.get(locale, admin.id);
      setSelectedAdmin(response.data);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : t("admins.errors.loadOne");
      showNotification(msg, "error");
    } finally {
      setModalLoading(false);
    }
  };

  const handleSaveAdmin = async (updated: UpdateWebsiteAdminRequest & Record<string, unknown>) => {
    if (!selectedAdmin) return;
    try {
      const response = await WebsiteAdminsService.update(locale, selectedAdmin.id, {
        ...(updated.password ? { password: updated.password, password_confirmation: updated.password_confirmation } : {}),
        first_name: updated.first_name,
        last_name: updated.last_name,
        email: updated.email,
        phone: updated.phone ?? null,
        position: updated.position ?? null,
        is_active: updated.is_active,
        role_ids: Array.isArray(updated.role_ids) ? (updated.role_ids as number[]).map(Number) : [],
      });
      setSelectedAdmin(response.data);
      setAdmins((prev) => prev.map((a) => (a.id === selectedAdmin.id ? response.data : a)));
      showNotification(t("admins.updated"), "success");
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : t("admins.errors.update");
      showNotification(msg, "error");
      throw err;
    }
  };

  const handleDeleteAdmin = (admin: WebsiteAdmin) => {
    setSelectedAdmin(admin);
    setDeleteDialogOpen(true);
  };

  const confirmDeleteAdmin = async () => {
    if (!selectedAdmin) return;
    try {
      await WebsiteAdminsService.delete(locale, selectedAdmin.id);
      setAdmins((prev) => prev.filter((a) => a.id !== selectedAdmin.id));
      setTotal((prev) => prev - 1);
      showNotification(t("admins.deleted"), "success");
      setDeleteDialogOpen(false);
      setSelectedAdmin(null);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : t("admins.errors.delete");
      showNotification(msg, "error");
    }
  };

  const renderCell = (admin: WebsiteAdmin, key: string) => {
    switch (key) {
      case "admin":
        return (
          <Box
            onClick={() => handleViewAdmin(admin)}
            onKeyDown={(e) => e.key === "Enter" && handleViewAdmin(admin)}
            role="button"
            tabIndex={0}
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1,
              cursor: "pointer",
              "&:hover .admin-name": { color: "primary.main" },
            }}>
            <Box
              sx={{
                width: 40,
                height: 40,
                borderRadius: "50%",
                bgcolor: admin.avatar?.url ? "transparent" : "primary.main",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: admin.avatar?.url ? undefined : "white",
                fontSize: "14px",
                fontWeight: 500,
                overflow: "hidden",
              }}>
              {admin.avatar?.url ? (
                <Box component="img" src={admin.avatar.url} alt="" sx={{ width: "100%", height: "100%", objectFit: "cover" }} />
              ) : (
                <ImageOutlinedIcon sx={{ fontSize: 22 }} />
              )}
            </Box>
            <Typography sx={{ fontSize: "15px", fontWeight: 500 }} className="admin-name text-black">
              {admin.first_name} {admin.last_name}
            </Typography>
          </Box>
        );
      case "email":
        return admin.email;
      case "position":
        return admin.position || "—";
      case "status":
        return (
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <Box
              sx={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                bgcolor: admin.is_active ? "success.main" : "error.main",
              }}
            />
            <Typography sx={{ fontSize: "12px" }}>{admin.is_active ? t("common.active") : t("common.inactive")}</Typography>
          </Box>
        );
      case "action":
        return (
          <Box sx={{ display: "flex", alignItems: "center" }}>
            {superAdmin && <IconButton aria-label={t("common.edit")} color="primary" size="small" onClick={() => handleViewAdmin(admin)}>
              <EditOutlinedIcon sx={{ fontSize: "16px" }} />
            </IconButton>}
            {superAdmin && currentUser?.id !== admin.id && (
              <IconButton aria-label={t("common.delete")} color="error" size="small" onClick={() => handleDeleteAdmin(admin)}>
                <DeleteOutlinedIcon sx={{ fontSize: "16px" }} />
              </IconButton>
            )}
          </Box>
        );
      default:
        return null;
    }
  };

  return (
    <>
      <Card sx={{ boxShadow: "none", borderRadius: "7px", mb: "25px", padding: { xs: "18px", sm: "20px", lg: "25px" } }} className="rmui-card">
        <Box>
          <Box sx={{ display: { xs: "block", sm: "flex" }, alignItems: "center", justifyContent: "space-between", mb: "25px" }}>
            <Box component="form" className="t-search-form" sx={{ width: "265px" }}>
              <SearchIcon className="t-search-form__icon" sx={{ fontSize: "1.25rem", color: "text.secondary" }} />
              <input
                type="text"
                className="t-input"
                placeholder={t("admins.search")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </Box>
            {superAdmin && <Link href={PageUrls.WebsiteDashboard.AddAdmin}>
              <Button
                variant="outlined"
                startIcon={<AddIcon sx={{ position: "relative", top: "-1px" }} />}
                sx={{ textTransform: "capitalize", borderRadius: "7px", fontWeight: 500, fontSize: "13px", padding: "6px 13px" }}
                color="primary">
                {t("admins.add")}
              </Button>
            </Link>}
          </Box>

          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}

          <Box sx={{ marginLeft: "-25px", marginRight: "-25px" }}>
            <TableContainer component={Paper} sx={{ boxShadow: "none", borderRadius: 0 }} className="rmui-table">
              <Table sx={{ minWidth: 800 }} aria-label={t("admins.tableLabel")}>
                <TableHead>
                  <TableRow className="wd-table-head-row">
                    {tableColumns.map((col) => (
                      <TableCell key={col.key} sx={{ fontWeight: 500, padding: "10px 20px", fontSize: "14px", minWidth: (col as any).minWidth, color: "text.primary" }} className="border-bottom">
                        {t(col.label)}
                      </TableCell>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={tableColumns.length} sx={{ textAlign: "center", py: 4 }}>
                        <CircularProgress />
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                          {t("admins.loading")}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ) : admins.length === 0 ? (
                    <TableEmptyState
                      colSpan={tableColumns.length}
                      icon={<PeopleOutlineOutlinedIcon />}
                      message={t("admins.empty")}
                    />
                  ) : (
                    admins.map((admin) => (
                      <TableRow key={admin.id}>
                        {tableColumns.map((col) => (
                          <TableCell key={col.key} sx={{ padding: "8px 20px", fontSize: "14px" }} className="border-bottom">
                            {renderCell(admin, col.key)}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))
                  )}
                  {!loading && admins.length > 0 && emptyRows > 0 && (
                    <TableRow style={{ height: 53 * emptyRows }}>
                      <TableCell colSpan={tableColumns.length} className="border-bottom" />
                    </TableRow>
                  )}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TablePagination
                      rowsPerPageOptions={[5, 10, 25, { label: t("common.all"), value: 9999 }]}
                      colSpan={tableColumns.length}
                      count={total}
                      rowsPerPage={rowsPerPage}
                      page={page}
                      onPageChange={(_, newPage) => setPage(newPage)}
                      onRowsPerPageChange={(e) => {
                        setRowsPerPage(parseInt(e.target.value, 10));
                        setPage(0);
                      }}
                      ActionsComponent={TablePaginationActions}
                      labelRowsPerPage={t("common.rowsPerPage")}
                      labelDisplayedRows={({ from, to, count }) =>
                        t("common.paginationDisplayed", {
                          from,
                          to,
                          count: count === -1 ? t("common.moreThan", { count: to }) : count,
                        })
                      }
                      sx={{ border: "none" }}
                    />
                  </TableRow>
                </TableFooter>
              </Table>
            </TableContainer>
          </Box>
        </Box>
      </Card>

      <ViewEditModal
        open={viewEditModalOpen}
        onClose={() => {
          setViewEditModalOpen(false);
          setSelectedAdmin(null);
        }}
        title={t("admins.websiteAdmin")}
        data={selectedAdmin}
        onSave={handleSaveAdmin}
        fields={websiteAdminModalFields}
        isLoading={modalLoading}
      />

      <DeleteConfirmDialog
        open={deleteDialogOpen}
        onClose={() => {
          setDeleteDialogOpen(false);
          setSelectedAdmin(null);
        }}
        onConfirm={confirmDeleteAdmin}
        title={t("admins.deleteTitle")}
        message={t("admins.deleteMessage")}
        itemName={selectedAdmin ? `${selectedAdmin.first_name} ${selectedAdmin.last_name} (${selectedAdmin.email})` : ""}
      />

      <Snackbar open={notification.open} autoHideDuration={6000} onClose={() => setNotification((p) => ({ ...p, open: false }))} anchorOrigin={{ vertical: "bottom", horizontal: "right" }}>
        <Alert onClose={() => setNotification((p) => ({ ...p, open: false }))} severity={notification.severity} sx={{ width: "100%" }}>
          {notification.message}
        </Alert>
      </Snackbar>
    </>
  );
}
