"use client";

import React, { useEffect, useState } from "react";
import Card from "@mui/material/Card";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import Alert from "@mui/material/Alert";
import CircularProgress from "@mui/material/CircularProgress";
import { useRouter } from "@/lib/router";
import { PageUrls } from "@/lib/pages";
import { RolesService } from "@/services/rolesService";
import { PermissionsService } from "@/services/permissionsService";
import type { PermissionGroup, RbacRole } from "@/types/rbac";
import { ApiError } from "@/lib/api-client";
import { useLocale, useTranslations } from "next-intl";
import { submitOnce } from "@/lib/submit-once";
import PermissionGroupPicker from "./PermissionGroupPicker";

interface RoleFormProps {
  roleId?: number;
}

export default function RoleForm({ roleId }: RoleFormProps) {
  const locale = useLocale();
  const router = useRouter();
  const t = useTranslations("common.dashboard");
  const isEdit = roleId != null;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [groups, setGroups] = useState<PermissionGroup[]>([]);
  const [role, setRole] = useState<RbacRole | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [permissionIds, setPermissionIds] = useState<number[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const permissionsRes = await PermissionsService.list(locale);
        if (cancelled) return;
        setGroups(permissionsRes.data.groups);

        if (isEdit && roleId) {
          const roleRes = await RolesService.get(locale, roleId);
          if (cancelled) return;
          const data = roleRes.data;
          setRole(data);
          setDisplayName(data.display_name);
          setName(data.name);
          setDescription(data.description ?? "");
          setPermissionIds(data.permission_ids ?? []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : t("roles.errors.loadOne"));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [locale, roleId, isEdit, t]);

  const [runSubmit] = useState(submitOnce);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        display_name: displayName.trim(),
        description: description.trim() || null,
        permission_ids: permissionIds,
        ...(name.trim() && role?.name !== "super-admin" ? { name: name.trim() } : {}),
      };

      if (isEdit && roleId) {
        await RolesService.update(locale, roleId, payload);
      } else {
        await RolesService.create(locale, payload);
      }
      router.push(PageUrls.WebsiteDashboard.Roles);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("roles.errors.save"));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Card sx={{ boxShadow: "none", borderRadius: "7px", p: 4, textAlign: "center" }}>
        <CircularProgress />
      </Card>
    );
  }

  return (
    <Card sx={{ boxShadow: "none", borderRadius: "7px", mb: "25px", padding: { xs: "18px", sm: "20px", lg: "25px" } }} className="rmui-card">
      <Typography color="text.secondary" sx={{ mb: 3, fontSize: "0.9rem" }}>
        {t("roles.formDescription")}
      </Typography>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      <Box component="form" onSubmit={event => {
        event.preventDefault();
        void runSubmit(() => handleSubmit(event));
      }}>
        <TextField
          fullWidth
          required
          label={t("roles.displayName")}
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          helperText={t("roles.displayNameHelp")}
          sx={{ mb: 2 }}
        />
        <TextField
          fullWidth
          label={t("roles.slug")}
          value={name}
          onChange={(e) => setName(e.target.value)}
          helperText={t("roles.slugHelp")}
          disabled={role?.name === "super-admin"}
          sx={{ mb: 2 }}
          inputProps={{ pattern: "[a-z0-9\\-]*" }}
        />
        <TextField
          fullWidth
          multiline
          minRows={3}
          label={t("roles.description")}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          helperText={t("roles.descriptionHelp")}
          sx={{ mb: 3 }}
        />

        <Typography sx={{ fontWeight: 600, mb: 1 }}>{t("roles.permissions")}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {t("roles.permissionsHelp")}
        </Typography>
        <PermissionGroupPicker groups={groups} selectedIds={permissionIds} onChange={setPermissionIds} />

        <Box sx={{ display: "flex", gap: 1.5, mt: 3 }}>
          <Button type="submit" variant="contained" disabled={saving || !displayName.trim()}>
            {saving ? t("common.saving") : isEdit ? t("common.saveChanges") : t("roles.add")}
          </Button>
          <Button variant="outlined" disabled={saving} onClick={() => router.push(PageUrls.WebsiteDashboard.Roles)}>
            {t("common.cancel")}
          </Button>
        </Box>
      </Box>
    </Card>
  );
}
