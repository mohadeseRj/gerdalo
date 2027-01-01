"use client";

import { Button, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TablePagination, TableRow, TextField } from "@mui/material";
import { useCallback, useEffect, useState } from "react";
import { PanelSectionState } from "@/components/panel/PanelSectionState";
import { useAuth } from "@/contexts/AuthContext";
import { adminName } from "@/lib/catalog-publication-form";
import { hasPermission } from "@/lib/permissions";
import { catalogAdminService, type AdminProduct } from "@/services/catalogAdminService";
import ProductPageDialog from "./ProductPageDialog";
import { useTranslations } from "next-intl";

/** Picks a published product and opens the settings of its storefront page (F-397). */
export default function ProductPages() {
  const panelText = useTranslations("panel.productPages");
  const { user } = useAuth();
  const canUpdate = hasPermission(user?.permissions, "catalog.products.update");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [result, setResult] = useState<{ items: AdminProduct[]; total: number }>();
  const [error, setError] = useState<unknown>();
  const [open, setOpen] = useState<{ id: number; name: string } | null>(null);

  const load = useCallback(() => {
    setError(undefined);
    const query = new URLSearchParams({ page: String(page + 1), per_page: "20", status: "published" });
    if (search.trim()) query.set("search", search.trim());
    catalogAdminService.products(query)
      .then(response => setResult({ items: response.products.data, total: response.products.total }))
      .catch(setError);
  }, [page, search]);
  useEffect(() => {
    const timer = setTimeout(load, search ? 300 : 0);
    return () => clearTimeout(timer);
  }, [load, search]);

  if (!result) return <PanelSectionState error={error} retry={load} />;
  return <>
    <TextField size="small" label={panelText("label")} value={search} sx={{ mb: 2 }}
      onChange={event => { setSearch(event.target.value); setPage(0); }} />
    <TableContainer component={Paper}>
      <Table size="small" aria-label={panelText("arialabel")}>
        <TableHead><TableRow><TableCell>{panelText("tableCell")}</TableCell><TableCell>{panelText("tableCell2")}</TableCell></TableRow></TableHead>
        <TableBody>
          {result.items.map(product => <TableRow key={product.id}>
            <TableCell>{adminName(product.translations) || `#${product.id}`}</TableCell>
            <TableCell><Button size="small" onClick={() => setOpen({ id: product.id, name: adminName(product.translations) })}>{panelText("button")}</Button></TableCell>
          </TableRow>)}
          {!result.items.length && <TableRow><TableCell colSpan={2} align="center">{panelText("tableCell3")}</TableCell></TableRow>}
        </TableBody>
      </Table>
      <TablePagination component="div" count={result.total} page={page} onPageChange={(_, value) => setPage(value)}
        rowsPerPage={20} rowsPerPageOptions={[20]} labelRowsPerPage={panelText("labelRowsPerPage")} />
    </TableContainer>
    {open && <ProductPageDialog product={open} canUpdate={canUpdate} onClose={() => setOpen(null)} />}
  </>;
}
