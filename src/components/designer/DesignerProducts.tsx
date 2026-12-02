"use client";

import { useEffect, useState } from "react";
import { Alert, Button, Chip, MenuItem, Pagination, Paper, Stack, TextField, Typography } from "@mui/material";
import { useTranslations } from "next-intl";
import apiClient, { ApiError } from "@/lib/api-client";
import { productsEndpoint, reviewStates, type Paged, type ProductSummary, type ReviewState } from "@/services/designerWorkflowService";

const colors = { draft: "default", pending_review: "info", approved: "success", rejected: "error" } as const;

export default function DesignerProducts() {
  const t = useTranslations("designer");
  const [list, setList] = useState<Paged<ProductSummary>>();
  const [status, setStatus] = useState<ReviewState | "">("");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState<number>();
  const [error, setError] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    const query = new URLSearchParams({ page: String(page), ...(status && { status }) });
    setList(undefined);
    setError("");
    apiClient<Paged<ProductSummary>>(`${productsEndpoint}?${query}`, { requiresAuth: true, signal: abort.signal })
      .then(setList).catch(() => { if (!abort.signal.aborted) setError(t("error")); });
    return () => abort.abort();
  }, [status, page, revision, t]);

  async function remove(product: ProductSummary) {
    if (!window.confirm(t("deleteProductConfirm"))) return;
    setBusy(product.id);
    setError("");
    try {
      await apiClient(`${productsEndpoint}/${product.id}`, { method: "DELETE", requiresAuth: true, body: JSON.stringify({ version: product.version }) });
      if (list?.data.length === 1 && page > 1) setPage(page - 1);
      else setRevision(value => value + 1);
    } catch (failure) {
      setError(t(failure instanceof ApiError && failure.status === 409 ? "cannotDeleteProduct" : "error"));
    } finally {
      setBusy(undefined);
    }
  }

  return <Stack spacing={2}>
    <Typography component="h1" variant="h4">{t("designerProducts")}</Typography>
    <Stack direction={{ xs: "column", sm: "row" }} gap={2}>
      <Button href="/studio/products/new/" variant="contained">{t("newProduct")}</Button>
      <TextField id="designer-review-status-filter" select label={t("status")} value={status} size="small" sx={{ minWidth: 180 }}
        onChange={event => { setStatus(event.target.value as ReviewState | ""); setPage(1); }}>
        <MenuItem value="">{t("allStatuses")}</MenuItem>
        {reviewStates.map(state => <MenuItem key={state} value={state}>{t(`counts.${state}`)}</MenuItem>)}
      </TextField>
    </Stack>
    {error && <Alert severity="error" action={<Button onClick={() => setRevision(value => value + 1)}>{t("retry")}</Button>}>{error}</Alert>}
    {!list && !error && <Typography role="status">{t("loading")}</Typography>}
    {list?.data.length === 0 && <Alert severity="info">{t("noDesignerProducts")}</Alert>}
    {list?.data.map(product => <Paper key={product.id} sx={{ p: 2 }}>
      <Stack spacing={1}>
        <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center">
          <Typography component="h2" variant="h6">{product.name}</Typography>
          <Chip color={colors[product.review_status]} size="small" label={t(`counts.${product.review_status}`)} />
        </Stack>
        {product.review_reason && <Typography>{t("reason")} — {product.review_reason}</Typography>}
        <Stack direction="row" gap={1} flexWrap="wrap">
          <Button href={`/studio/products/${product.id}/`}>{t(product.review_status === "pending_review" ? "details"
            : product.review_status === "rejected" ? "reviseProduct" : "editProduct")}</Button>
          {["draft", "rejected"].includes(product.review_status) && <Button color="error" loading={busy === product.id}
            disabled={Boolean(busy)} onClick={() => void remove(product)}>{t("deleteProduct")}</Button>}
        </Stack>
      </Stack>
    </Paper>)}
    {!!list && list.last_page > 1 && <Pagination count={list.last_page} page={page} onChange={(_, selected) => setPage(selected)} />}
  </Stack>;
}
