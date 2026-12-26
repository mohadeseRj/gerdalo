"use client";

import React from "react";
import Box from "@mui/material/Box";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import Typography from "@mui/material/Typography";
import { useTranslations } from "next-intl";
import type { PermissionGroup } from "@/types/rbac";
import { permissionMessageKey } from "@/lib/permissions";

interface PermissionGroupPickerProps {
  groups: PermissionGroup[];
  selectedIds: number[];
  onChange: (ids: number[]) => void;
  disabled?: boolean;
}

export default function PermissionGroupPicker({
  groups,
  selectedIds,
  onChange,
  disabled = false,
}: PermissionGroupPickerProps) {
  const t = useTranslations("common.dashboard.permissions");
  const selectedSet = new Set(selectedIds);
  const matrix = groups.filter(group => group.permissions.some(permission => permission.name.startsWith("panel.")));
  const other = groups.filter(group => !matrix.includes(group));

  const toggleOne = (id: number, checked: boolean) => {
    const next = new Set(selectedSet);
    if (checked) next.add(id);
    else next.delete(id);
    onChange(Array.from(next));
  };

  const toggleGroup = (group: PermissionGroup, checked: boolean) => {
    const next = new Set(selectedSet);
    for (const permission of group.permissions) {
      if (checked) next.add(permission.id);
      else next.delete(permission.id);
    }
    onChange(Array.from(next));
  };

  const groupLabel = (group: string) => {
    const key = `groups.${group}` as Parameters<typeof t>[0];
    return t.has(key) ? t(key) : group;
  };

  const itemLabel = (name: string, field: "displayName" | "description", fallback: string | null) => {
    const key = `items.${permissionMessageKey(name)}.${field}` as Parameters<typeof t>[0];
    return t.has(key) ? t(key) : fallback ?? name;
  };

  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
        gap: 2,
        alignItems: "start",
      }}
    >
      {matrix.map(group => <Box key={group.group} sx={{ gridColumn: "1 / -1" }}>
        <Typography fontWeight="bold">{group.group}</Typography>
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(2, 1fr)", sm: "repeat(6, 1fr)" } }}>
          {group.permissions.map(permission => <FormControlLabel key={permission.id} label={permission.display_name}
            control={<Checkbox checked={selectedSet.has(permission.id)} disabled={disabled}
              onChange={event => toggleOne(permission.id, event.target.checked)} />} />)}
        </Box>
      </Box>)}
      {other.map((group) => {
        const groupIds = group.permissions.map((p) => p.id);
        const selectedInGroup = groupIds.filter((id) => selectedSet.has(id)).length;
        const allSelected = selectedInGroup === groupIds.length && groupIds.length > 0;
        const someSelected = selectedInGroup > 0 && !allSelected;

        return (
          <Box
            key={group.group}
            sx={{
              border: 1,
              borderColor: "divider",
              borderRadius: "7px",
              p: 2,
              height: "100%",
            }}
          >
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1.5 }}>
              <Checkbox
                checked={allSelected}
                indeterminate={someSelected}
                disabled={disabled}
                onChange={(e) => toggleGroup(group, e.target.checked)}
                sx={{ p: 0.5 }}
              />
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontWeight: 600, fontSize: "0.95rem", lineHeight: 1.3 }}>
                  {groupLabel(group.group)}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {selectedInGroup}/{groupIds.length}
                </Typography>
              </Box>
            </Box>

            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: {
                  xs: "1fr",
                  sm: "1fr 1fr",
                },
                gap: 1,
                columnGap: 2,
              }}
            >
              {group.permissions.map((permission) => (
                <FormControlLabel
                  key={permission.id}
                  control={
                    <Checkbox
                      checked={selectedSet.has(permission.id)}
                      disabled={disabled}
                      onChange={(e) => toggleOne(permission.id, e.target.checked)}
                      sx={{ p: 0.5, alignSelf: "flex-start", mt: 0.15 }}
                    />
                  }
                  label={
                    <Box sx={{ minWidth: 0 }}>
                      <Typography sx={{ fontSize: "0.875rem", fontWeight: 500, lineHeight: 1.35 }}>
                        {itemLabel(permission.name, "displayName", permission.display_name)}
                      </Typography>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: "block", lineHeight: 1.35 }}
                      >
                        {itemLabel(permission.name, "description", permission.description)}
                      </Typography>
                    </Box>
                  }
                  sx={{ alignItems: "flex-start", m: 0, width: "100%" }}
                />
              ))}
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}
