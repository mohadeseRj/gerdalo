"use client";

import React from "react";
import Box from "@mui/material/Box";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import Typography from "@mui/material/Typography";
import Accordion from "@mui/material/Accordion";
import AccordionSummary from "@mui/material/AccordionSummary";
import AccordionDetails from "@mui/material/AccordionDetails";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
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
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
      {groups.map((group) => {
        const groupIds = group.permissions.map((p) => p.id);
        const selectedInGroup = groupIds.filter((id) => selectedSet.has(id)).length;
        const allSelected = selectedInGroup === groupIds.length && groupIds.length > 0;
        const someSelected = selectedInGroup > 0 && !allSelected;

        return (
          <Accordion key={group.group} defaultExpanded disableGutters elevation={0} sx={{ border: 1, borderColor: "divider", borderRadius: "7px !important", "&:before": { display: "none" } }}>
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1, width: "100%", pr: 1 }}>
                <Checkbox
                  checked={allSelected}
                  indeterminate={someSelected}
                  disabled={disabled}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => toggleGroup(group, e.target.checked)}
                />
                <Box sx={{ flex: 1 }}>
                  <Typography sx={{ fontWeight: 600, fontSize: "0.95rem" }}>{groupLabel(group.group)}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    {selectedInGroup}/{groupIds.length}
                  </Typography>
                </Box>
              </Box>
            </AccordionSummary>
            <AccordionDetails sx={{ pt: 0, pb: 2, px: 2 }}>
              <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5, pl: 1 }}>
                {group.permissions.map((permission) => (
                  <Box key={permission.id} sx={{ py: 0.5 }}>
                    <FormControlLabel
                      control={
                        <Checkbox
                          checked={selectedSet.has(permission.id)}
                          disabled={disabled}
                          onChange={(e) => toggleOne(permission.id, e.target.checked)}
                        />
                      }
                      label={
                        <Box>
                          <Typography sx={{ fontSize: "0.9rem", fontWeight: 500 }}>
                            {itemLabel(permission.name, "displayName", permission.display_name)}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                            {itemLabel(permission.name, "description", permission.description)}
                          </Typography>
                        </Box>
                      }
                      sx={{ alignItems: "flex-start", m: 0 }}
                    />
                  </Box>
                ))}
              </Box>
            </AccordionDetails>
          </Accordion>
        );
      })}
    </Box>
  );
}
