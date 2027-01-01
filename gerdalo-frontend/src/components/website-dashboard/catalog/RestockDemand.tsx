"use client";

import { Button, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow } from "@mui/material";
import { useCallback, useEffect, useState } from "react";
import { PanelSectionState } from "@/components/panel/PanelSectionState";
import { Link } from "@/i18n/routing";
import apiClient from "@/lib/api-client";
import { PageUrls } from "@/lib/pages";
import { useTranslations } from "next-intl";

type Row = {
  variant_id: number; product_id: number | null; raw_model_id: number | null; waiting: number;
  name: string; color: string | null; size: string | null; model: string | null; sku: string;
};

/** How many people wait for each combination (F-413). */
export default function RestockDemand() {
  const panelText = useTranslations("panel.restockDemand");
  const [rows, setRows] = useState<Row[]>();
  const [error, setError] = useState<unknown>();
  const load = useCallback(() => {
    setError(undefined);
    apiClient<Row[]>("/v1/admin/catalog/restock-requests", { requiresAuth: true, cache: "no-store" }).then(setRows).catch(setError);
  }, []);
  useEffect(load, [load]);

  if (!rows) return <PanelSectionState error={error} retry={load} />;
  return <TableContainer component={Paper}>
    <Table size="small" aria-label={panelText("arialabel")}>
      <TableHead><TableRow>
        {[panelText("tableRow"), panelText("tableRow2"), panelText("tableRow3"), panelText("tableRow4"), panelText("tableRow5"), panelText("tableRow6"), panelText("tableRow7")].map(label => <TableCell key={label}>{label}</TableCell>)}
      </TableRow></TableHead>
      <TableBody>
        {rows.map(row => <TableRow key={`${row.variant_id}-${row.product_id}`}>
          <TableCell>{row.name}</TableCell>
          <TableCell>{row.color ?? "—"}</TableCell>
          <TableCell>{row.size ?? "—"}</TableCell>
          <TableCell>{row.model ?? "—"}</TableCell>
          <TableCell dir="ltr">{row.sku}</TableCell>
          <TableCell>{row.waiting.toLocaleString("fa-IR")}</TableCell>
          <TableCell>
            <Button size="small" component={Link} href={row.raw_model_id
              ? `${PageUrls.WebsiteDashboard.CatalogRawProducts}${row.raw_model_id}/`
              : `${PageUrls.WebsiteDashboard.CatalogProducts}?q=${encodeURIComponent(row.name)}`}>{panelText("tableRow7")}</Button>
          </TableCell>
        </TableRow>)}
        {!rows.length && <TableRow><TableCell colSpan={7} align="center">{panelText("tableCell")}</TableCell></TableRow>}
      </TableBody>
    </Table>
  </TableContainer>;
}
