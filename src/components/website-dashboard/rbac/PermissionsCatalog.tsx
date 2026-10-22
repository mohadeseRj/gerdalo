"use client";

import React, { useEffect, useState } from "react";
import Card from "@mui/material/Card";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Accordion from "@mui/material/Accordion";
import AccordionSummary from "@mui/material/AccordionSummary";
import AccordionDetails from "@mui/material/AccordionDetails";
import Alert from "@mui/material/Alert";
import CircularProgress from "@mui/material/CircularProgress";
import Chip from "@mui/material/Chip";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import CloseIcon from "@mui/icons-material/Close";
import SearchIcon from "@mui/icons-material/Search";
import { PermissionsService } from "@/services/permissionsService";
import type { PermissionGroup, RbacPermission } from "@/types/rbac";
import { ApiError } from "@/lib/api-client";
import { useLocale, useTranslations } from "next-intl";

export default function PermissionsCatalog() {
  const locale = useLocale();
  const t = useTranslations("common.dashboard");
  const [groups, setGroups] = useState<PermissionGroup[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selected, setSelected] = useState<RbacPermission | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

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
        const res = await PermissionsService.list(locale, {
          search: debouncedSearch || undefined,
        });
        if (cancelled) return;
        setGroups(res.data.groups);
        setTotal(res.data.total);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : t("permissions.errors.load"));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [locale, debouncedSearch, t]);

  const openDetail = async (permission: RbacPermission) => {
    setSelected(permission);
    setDetailLoading(true);
    try {
      const res = await PermissionsService.get(locale, permission.id);
      setSelected(res.data);
    } catch {
      // Keep list item data if detail fetch fails
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <>
      <Card sx={{ boxShadow: "none", borderRadius: "7px", mb: "25px", padding: { xs: "18px", sm: "20px", lg: "25px" } }} className="rmui-card">
        <Typography color="text.secondary" sx={{ mb: 2, fontSize: "0.9rem" }}>
          {t("permissions.pageDescription")}
        </Typography>

        <Box component="form" className="t-search-form" sx={{ width: { xs: "100%", sm: "320px" }, mb: 3 }}>
          <SearchIcon className="t-search-form__icon" sx={{ fontSize: "1.25rem", color: "text.secondary" }} />
          <input
            type="text"
            className="t-input"
            placeholder={t("permissions.search")}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </Box>

        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        {loading ? (
          <Box sx={{ textAlign: "center", py: 4 }}>
            <CircularProgress />
          </Box>
        ) : groups.length === 0 ? (
          <Typography color="text.secondary" sx={{ py: 4, textAlign: "center" }}>
            {t("permissions.empty")}
          </Typography>
        ) : (
          <>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              {t("permissions.totalCount", { count: total })}
            </Typography>
            <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
              {groups.map((group) => (
                <Accordion key={group.group} defaultExpanded disableGutters elevation={0} sx={{ border: 1, borderColor: "divider", borderRadius: "7px !important", "&:before": { display: "none" } }}>
                  <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                      <Typography sx={{ fontWeight: 600 }}>{group.group}</Typography>
                      <Chip size="small" label={group.permissions.length} />
                    </Box>
                  </AccordionSummary>
                  <AccordionDetails sx={{ pt: 0 }}>
                    <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
                      {group.permissions.map((permission) => (
                        <Box
                          key={permission.id}
                          onClick={() => openDetail(permission)}
                          sx={{
                            p: 1.5,
                            borderRadius: "7px",
                            cursor: "pointer",
                            bgcolor: "action.hover",
                            "&:hover": { bgcolor: "action.selected" },
                          }}
                        >
                          <Typography sx={{ fontWeight: 500 }}>{permission.display_name}</Typography>
                          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                            {permission.description}
                          </Typography>
                          <Typography variant="caption" color="text.disabled" sx={{ fontFamily: "monospace", mt: 0.5, display: "block" }}>
                            {permission.name}
                          </Typography>
                        </Box>
                      ))}
                    </Box>
                  </AccordionDetails>
                </Accordion>
              ))}
            </Box>
          </>
        )}
      </Card>

      <Drawer anchor="right" open={!!selected} onClose={() => setSelected(null)} PaperProps={{ sx: { width: { xs: "100%", sm: 420 }, p: 3 } }}>
        {selected && (
          <Box>
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", mb: 2 }}>
              <Typography variant="h6" sx={{ fontWeight: 600, pr: 2 }}>
                {selected.display_name}
              </Typography>
              <IconButton onClick={() => setSelected(null)} size="small">
                <CloseIcon />
              </IconButton>
            </Box>

            {detailLoading ? (
              <CircularProgress size={24} />
            ) : (
              <>
                <Chip label={selected.group} size="small" sx={{ mb: 2 }} />
                <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
                  {t("permissions.slug")}
                </Typography>
                <Typography variant="body2" sx={{ fontFamily: "monospace", mb: 2, wordBreak: "break-all" }}>
                  {selected.name}
                </Typography>

                <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
                  {t("permissions.explanation")}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                  {selected.description || "—"}
                </Typography>

                <Typography variant="subtitle2" sx={{ mb: 1 }}>
                  {t("permissions.usedByRoles")}
                </Typography>
                {selected.roles && selected.roles.length > 0 ? (
                  <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
                    {selected.roles.map((role) => (
                      <Box key={role.id} sx={{ p: 1.5, borderRadius: "7px", bgcolor: "action.hover" }}>
                        <Typography sx={{ fontWeight: 500 }}>{role.display_name}</Typography>
                        {role.description && (
                          <Typography variant="caption" color="text.secondary">
                            {role.description}
                          </Typography>
                        )}
                      </Box>
                    ))}
                  </Box>
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    {t("permissions.noRoles")}
                  </Typography>
                )}
              </>
            )}
          </Box>
        )}
      </Drawer>
    </>
  );
}
