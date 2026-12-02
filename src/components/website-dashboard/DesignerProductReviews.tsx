"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  Alert, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem,
  Pagination, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from "@mui/material";
import { useFormatter, useTranslations } from "next-intl";
import { useAuth } from "@/contexts/AuthContext";
import DesignPreview from "@/components/designer/DesignPreview";
import { useCatalogUnsaved } from "@/components/website-dashboard/catalog/useCatalogUnsaved";
import apiClient, { ApiError } from "@/lib/api-client";
import { PageUrls } from "@/lib/pages";
import { hasPermission } from "@/lib/permissions";
import {
  designFileEndpoint, reviewEndpoint, reviewStates, type AdminReviewDetail, type AdminReviewSummary, type DesignVersion, type Paged,
} from "@/services/designerWorkflowService";

const colors = { draft: "default", pending_review: "info", approved: "success", rejected: "error" } as const;
type Decision = { scope: "product" | "design"; action: "approve" | "reject" | "reopen" };

export default function DesignerProductReviews() {
  const t = useTranslations("designer");
  const format = useFormatter();
  const { user, loading } = useAuth();
  const allowed = hasPermission(user?.permissions, "designers.products.view");
  const canSeeDesign = hasPermission(user?.permissions, "designers.designs.view");
  const [query, setQuery] = useState({ status: "pending_review", page: "1" });
  const [page, setPage] = useState<Paged<AdminReviewSummary>>();
  const [revision, setRevision] = useState(0);
  const [listError, setListError] = useState(false);
  const [selected, setSelected] = useState<number>();
  const [detail, setDetail] = useState<AdminReviewDetail>();
  const [pending, setPending] = useState<Decision>();
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const may = (decision: Decision) => hasPermission(user?.permissions,
    `designers.${decision.scope === "product" ? "products" : "designs"}.${decision.action}`);
  const date = (value: string | null) => value ? format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short" }) : t("none");

  useEffect(() => {
    if (!allowed) return;
    const abort = new AbortController();
    setPage(undefined);
    setListError(false);
    apiClient<Paged<AdminReviewSummary>>(`${reviewEndpoint}?${new URLSearchParams(query)}`, { requiresAuth: true, signal: abort.signal })
      .then(setPage).catch(() => { if (!abort.signal.aborted) setListError(true); });
    return () => abort.abort();
  }, [allowed, query, revision]);

  useEffect(() => {
    if (!selected || !allowed) return;
    const abort = new AbortController();
    apiClient<{ data: AdminReviewDetail }>(`${reviewEndpoint}/${selected}`, { requiresAuth: true, signal: abort.signal })
      .then(result => setDetail(result.data)).catch(() => { if (!abort.signal.aborted) setError(t("error")); });
    return () => abort.abort();
  }, [allowed, selected, t]);

  const close = useCatalogUnsaved(Boolean(reason.trim()), () => {
    setSelected(undefined);
    setDetail(undefined);
    setPending(undefined);
    setReason("");
    setError("");
    setSaved(false);
    setReasonError(false);
  }, t("unsaved"));

  function filter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries([...new FormData(event.currentTarget).entries()].map(([key, value]) => [key, String(value).trim()])
      .filter(([, value]) => value !== ""));
    setQuery({ ...fields, status: fields.status || "pending_review", page: "1" });
  }

  async function decide(decision: Decision) {
    if (!detail || saving || !may(decision)) return;
    const design = detail.design;
    if (decision.scope === "design" && !design) return;
    setSaving(true);
    setSaved(false);
    setError("");
    setReasonError(false);
    try {
      if (decision.scope === "design" && design) {
        const { data } = await apiClient<{ data: DesignVersion }>(`${designFileEndpoint(design, true)}/${decision.action}`, {
          method: "POST", requiresAuth: true, body: JSON.stringify({ reason: reason || null }),
        });
        setDetail({ ...detail, design: data });
      } else {
        const path = `${reviewEndpoint}/${detail.id}`;
        await apiClient(`${path}/${decision.action}`, {
          method: "POST", requiresAuth: true, body: JSON.stringify({ version: detail.version, reason: reason || null }),
        });
        setRevision(value => value + 1);
        const { data } = await apiClient<{ data: AdminReviewDetail }>(path, { requiresAuth: true });
        setDetail(data);
      }
      setPending(undefined);
      setReason("");
      setSaved(true);
    } catch (failure) {
      if (failure instanceof ApiError && failure.errors?.reason) setReasonError(true);
      else if (failure instanceof ApiError && failure.errors?.design_version_id) setError(t("productIssues.design_rejected"));
      else setError(t(failure instanceof ApiError && failure.status === 409 ? "productConflict" : "error"));
    } finally {
      setSaving(false);
    }
  }

  function choose(decision: Decision) {
    if (decision.action === "reject") {
      setPending(decision);
      setReason("");
      setSaved(false);
    } else {
      void decide(decision);
    }
  }

  if (loading) return <Typography role="status">{t("loading")}</Typography>;
  if (!allowed) return <Alert severity="warning">{t("forbidden")}</Alert>;
  const productActions: Decision[] = detail?.review_status === "pending_review"
    ? [{ scope: "product", action: "approve" }, { scope: "product", action: "reject" }]
    : detail?.review_status === "approved" ? [{ scope: "product", action: "reopen" }] : [];
  return <Stack spacing={2}>
    <Typography component="h1" variant="h5">{t("reviewQueue")}</Typography>
    <Stack component="form" direction="row" gap={1.5} flexWrap="wrap" onSubmit={filter}>
      <TextField id="review-search" name="q" label={t("productSearch")} size="small" />
      <TextField id="review-designer" name="designer" label={t("designerSearch")} size="small" />
      <TextField id="review-type" name="product_type" label={t("productType")} size="small" />
      <TextField id="review-status" name="status" label={t("status")} select defaultValue="pending_review" size="small" sx={{ minWidth: 130 }}>
        {reviewStates.map(key => <MenuItem key={key} value={key}>{t(`counts.${key}`)}</MenuItem>)}
      </TextField>
      {(["from", "to"] as const).map(key => <TextField key={key} id={`review-${key}`} name={key} label={t(`reviewDate.${key}`)}
        type="date" slotProps={{ inputLabel: { shrink: true } }} size="small" />)}
      <Button type="submit" variant="contained">{t("searchButton")}</Button>
    </Stack>
    {listError && <Alert severity="error" action={<Button onClick={() => setRevision(value => value + 1)}>{t("retry")}</Button>}>{t("error")}</Alert>}
    {!page && !listError && <Typography role="status">{t("loading")}</Typography>}
    {page?.data.length === 0 && <Alert severity="info">{t("noDesignerProducts")}</Alert>}
    {!!page?.data.length && <TableContainer>
      <Table aria-label={t("reviewQueue")}>
        <TableHead><TableRow>{["name", "designerName", "productType", "submittedAt", "status", "details"].map(key =>
          <TableCell key={key} scope="col">{t(key)}</TableCell>)}</TableRow></TableHead>
        <TableBody>{page.data.map(item => <TableRow key={item.id}>
          <TableCell component="th" scope="row">{item.name}</TableCell>
          <TableCell>{item.designer.name}</TableCell><TableCell>{item.product_type}</TableCell><TableCell>{date(item.review_submitted_at)}</TableCell>
          <TableCell><Chip size="small" color={colors[item.review_status]} label={t(`counts.${item.review_status}`)} /></TableCell>
          <TableCell><Button aria-label={`${t("details")} ${item.name}`} onClick={() => setSelected(item.id)}>{t("details")}</Button></TableCell>
        </TableRow>)}</TableBody>
      </Table>
    </TableContainer>}
    {page && page.last_page > 1 && <Pagination count={page.last_page} page={page.current_page}
      onChange={(_, selectedPage) => setQuery({ ...query, page: String(selectedPage) })} />}
    <Dialog open={selected !== undefined} onClose={() => { if (!saving) close(); }} fullWidth maxWidth="md" aria-labelledby="product-review-title">
      <DialogTitle id="product-review-title">{detail?.name ?? t("details")}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} aria-busy={saving}>
          {error && <Alert severity="error">{error}</Alert>}
          {saved && <Alert severity="success">{t("saved")}</Alert>}
          {!detail && !error && <Typography role="status">{t("loading")}</Typography>}
          {detail && <>
            <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center">
              <Chip color={colors[detail.review_status]} label={t(`counts.${detail.review_status}`)} />
              <Typography>{detail.designer.name} · {detail.product_type} · {date(detail.review_submitted_at)}</Typography>
            </Stack>
            {detail.review_reason && <Alert severity="warning">{t("reason")} — {detail.review_reason}</Alert>}
            <Typography>{t("productFields.model_ids")} — {detail.models.map(model => model.name).join("، ") || t("none")}</Typography>
            <Typography>{t("productFields.share_toman")} — {detail.share_toman === null ? t("none") : format.number(detail.share_toman)}</Typography>
            {detail.variants.map(item => <Typography key={item.id}>
              {t("reviewVariantPrice", { label: item.sku, base: format.number(item.base_price_toman),
                share: item.designer_share_toman === null ? t("none") : format.number(item.designer_share_toman),
                total: format.number(item.unit_price) })}
            </Typography>)}
            {(["fa", "en"] as const).map(locale => detail.translations[locale]?.name && <Stack key={locale} spacing={0.5}>
              <Typography fontWeight={700}>{t(`languages.${locale}`)} — {detail.translations[locale]?.name}</Typography>
              <Typography>{detail.translations[locale]?.description?.replace(/<[^>]*>/g, " ")}</Typography>
            </Stack>)}
            {detail.design && canSeeDesign && <Stack spacing={1}>
              <Typography component="h2" variant="h6">{t("designVersion")} — {detail.design.original_name}</Typography>
              <Typography>{t(`designReview.${detail.design.review_status || "pending"}`)}</Typography>
              {detail.design.review_reason && <Typography>{t("reason")} — {detail.design.review_reason}</Typography>}
              <DesignPreview version={detail.design} admin />
              {!detail.design.review_status && !pending && <Stack direction="row" gap={1}>
                {(["approve", "reject"] as const).map(action => {
                  const decision = { scope: "design", action } as const;
                  return may(decision) && <Button key={action} onClick={() => choose(decision)} disabled={saving}>{t(`designActions.${action}`)}</Button>;
                })}
              </Stack>}
            </Stack>}
            {pending && <Stack component="form" spacing={1} onSubmit={event => { event.preventDefault(); void decide(pending); }}>
              <TextField id="product-review-reason" label={t("reason")} required={pending.scope === "product"} multiline autoFocus
                value={reason} onChange={event => setReason(event.target.value)} disabled={saving} error={reasonError}
                helperText={reasonError && t("invalidField")} slotProps={{ htmlInput: { maxLength: 2000 } }} />
              <Button type="submit" loading={saving} color="error" variant="contained">{t(pending.scope === "design" ? "designActions.reject" : "actions.reject")}</Button>
            </Stack>}
            {detail.review_status === "approved" && <Alert severity="info">{t("separatePublication")}</Alert>}
            {!pending && hasPermission(user?.permissions, "catalog.products.view") && <Button sx={{ alignSelf: "start" }}
              href={`${PageUrls.WebsiteDashboard.CatalogProducts}?product_id=${detail.id}`}>{t("editCatalogProduct")}</Button>}
          </>}
        </Stack>
      </DialogContent>
      <DialogActions>
        {!pending && productActions.filter(may).map(decision => <Button key={decision.action} disabled={saving}
          onClick={() => choose(decision)}>{t(decision.action === "reopen" ? "reopenProductReview" : `actions.${decision.action}`)}</Button>)}
        <Button onClick={close} disabled={saving}>{t("close")}</Button>
      </DialogActions>
    </Dialog>
  </Stack>;
}
