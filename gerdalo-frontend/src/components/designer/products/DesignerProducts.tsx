"use client";

import { useEffect, useState } from "react";
import { Button, Chip, MenuItem, Stack, TableCell, TableRow, TextField } from "@mui/material";
import { useTranslations } from "next-intl";
import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import PanelConfirmDialog from "@/components/panel/PanelConfirmDialog";
import { PanelFeedback, PanelPagination, PanelTable } from "@/components/panel/PanelList";
import { ApiError } from "@/lib/api-client";
import { deleteDesignerProduct, getDesignerProducts, reviewStates, type Paged, type ProductSummary, type ReviewState } from "@/services/designerWorkflowService";

const colors = { draft: "default", pending_review: "info", approved: "success", rejected: "error" } as const;

export default function DesignerProducts() {
  const t = useTranslations("designer");
  const deletion = useTranslations("common.catalogDeletion");
  const common = useTranslations("common.dashboard.common");
  const [list, setList] = useState<Paged<ProductSummary>>();
  const [status, setStatus] = useState<ReviewState | "">("");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState<number>();
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<ProductSummary>();
  useEffect(() => {
    const abort = new AbortController();
    setList(undefined);
    setError("");
    getDesignerProducts(page, status, abort.signal)
      .then(setList).catch(() => { if (!abort.signal.aborted) setError(t("error")); });
    return () => abort.abort();
  }, [status, page, revision, t]);

  async function remove(product: ProductSummary) {
    setConfirm(undefined);
    setBusy(product.id);
    setError("");
    try {
      await deleteDesignerProduct(product);
      if (list?.data.length === 1 && page > 1) setPage(page - 1);
      else setRevision(value => value + 1);
    } catch (failure) {
      setError(t(failure instanceof ApiError && failure.status === 409 ? "cannotDeleteProduct" : "error"));
    } finally {
      setBusy(undefined);
    }
  }

  return <Stack spacing={2}>
    <PanelBreadcrumb title={t("designerProducts")} heading="h1"
      items={[{ href: "/studio/", label: t("dashboard"), home: true }, { label: t("designerProducts") }]} />
    <Stack direction={{ xs: "column", sm: "row" }} gap={2}>
      <Button href="/studio/products/new/" variant="contained">{t("newProduct")}</Button>
      <TextField id="designer-review-status-filter" select label={t("status")} value={status} size="small" sx={{ minWidth: 180 }}
        onChange={event => { setStatus(event.target.value as ReviewState | ""); setPage(1); }}>
        <MenuItem value="">{t("allStatuses")}</MenuItem>
        {reviewStates.map(state => <MenuItem key={state} value={state}>{t(`counts.${state}`)}</MenuItem>)}
      </TextField>
    </Stack>
    <PanelFeedback error={error} retry={{ label: t("retry"), run: () => setRevision(value => value + 1) }}
      loading={!list && !error ? t("loading") : undefined}
      empty={list?.data.length === 0 ? t("noDesignerProducts") : undefined} />
    {!!list?.data.length && <PanelTable label={t("designerProducts")} columns={[t("name"), t("status"), t("reason"), t("details")]}>
      {list.data.map(product => <TableRow key={product.id}>
        <TableCell component="th" scope="row">{product.name}</TableCell>
        <TableCell><Chip color={colors[product.review_status]} size="small" label={t(`counts.${product.review_status}`)} /></TableCell>
        <TableCell>{product.review_reason}</TableCell>
        <TableCell><Stack direction="row" gap={1} flexWrap="wrap">
          <Button href={`/studio/products/${product.id}/`}>{t(product.review_status === "pending_review" ? "details"
            : product.review_status === "rejected" ? "reviseProduct" : "editProduct")}</Button>
          {["draft", "rejected"].includes(product.review_status) && <Button color="error" loading={busy === product.id}
            disabled={Boolean(busy)} onClick={() => setConfirm(product)}>{t("deleteProduct")}</Button>}
        </Stack></TableCell>
      </TableRow>)}
    </PanelTable>}
    {list && <PanelPagination count={list.last_page} page={page} onPage={setPage} />}
    <PanelConfirmDialog open={!!confirm} title={t("deleteProduct")} description={deletion("product", { name: confirm?.name ?? "" })}
      cancel={common("cancel")} confirm={t("deleteProduct")}
      onCancel={() => setConfirm(undefined)} onConfirm={() => { if (confirm) void remove(confirm); }} />
  </Stack>;
}
