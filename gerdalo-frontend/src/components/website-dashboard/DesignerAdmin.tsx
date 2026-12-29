"use client";
import { useSearchParams } from "next/navigation";

import { useEffect, useState, type FormEvent } from "react";
import {
  Alert, Avatar, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem,
  Pagination, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from "@mui/material";
import { useFormatter, useTranslations } from "next-intl";
import { useAuth } from "@/contexts/AuthContext";
import apiClient, { ApiError } from "@/lib/api-client";
import { hasPermission } from "@/lib/permissions";
import { PageUrls } from "@/lib/pages";
import DesignerSeoForm from "@/components/website-dashboard/DesignerSeoForm";
import DesignerProfileForm from "@/components/designer/settings/DesignerProfileForm";
import { usePanelUnsaved } from "@/components/panel/usePanelUnsaved";
import {
  designerStatuses, type DesignerDetail, type DesignerSummary,
} from "@/services/designerService";
import { adminDesignersEndpoint as endpoint, designerTransitions } from "@/services/designerAdminService";
import SellerGuideAdmin from "./SellerGuideAdmin";
import SellerReview from "./SellerReview";

type DesignerPage = { data: DesignerSummary[]; current_page: number; last_page: number };
type Action = (typeof designerTransitions)[keyof typeof designerTransitions][number];

export default function DesignerAdmin() {
  const initialQuery = useSearchParams().get("q") ?? "";
  const t = useTranslations("designer");
  const account = useTranslations("common.marketplaceProfile");
  const format = useFormatter();
  const { user, loading } = useAuth();
  const permissions = user?.permissions;
  const allowed = hasPermission(permissions, "designers.view");
  const [query, setQuery] = useState({ q: initialQuery, status: "", page: 1 });
  const [list, setList] = useState<DesignerPage>();
  const [selected, setSelected] = useState<number>();
  const [detail, setDetail] = useState<DesignerDetail>();
  const [expanded, setExpanded] = useState(false);
  const [decision, setDecision] = useState<Action>('reject');
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileDirty, setProfileDirty] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [listError, setListError] = useState(false);
  const [error, setError] = useState("");
  const [reasonError, setReasonError] = useState(false);
  const [saved, setSaved] = useState(false);
  const date = (value: string | null) => value ? format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short" }) : t("none");

  useEffect(() => {
    if (!allowed) return;
    const abort = new AbortController();
    const params = new URLSearchParams({ q: query.q, status: query.status, page: String(query.page) });
    setListError(false);
    apiClient<DesignerPage>(`${endpoint}?${params}`, { requiresAuth: true, signal: abort.signal })
      .then(setList).catch(() => { if (!abort.signal.aborted) setListError(true); });
    return () => abort.abort();
  }, [allowed, query]);

  useEffect(() => {
    if (!selected || !allowed) return;
    const abort = new AbortController();
    apiClient<{ data: DesignerDetail }>(`${endpoint}/${selected}`, { requiresAuth: true, signal: abort.signal })
      .then(({ data }) => setDetail(data)).catch(() => { if (!abort.signal.aborted) setError(t("error")); });
    return () => abort.abort();
  }, [allowed, selected, t]);

  const discardAndClose = usePanelUnsaved(Boolean(reason.trim()) || profileDirty, () => {
    setSelected(undefined);
    setDetail(undefined);
    setExpanded(false);
    setEditingProfile(false);
    setProfileDirty(false);
    setReason("");
    setReasonError(false);
    setError("");
    setSaved(false);
  }, t("unsaved"));

  function close() {
    if (!busy) discardAndClose();
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setList(undefined);
    setQuery({ q: String(data.get("q") || ""), status: String(data.get("status") || ""), page: 1 });
  }

  async function transition(action: Action) {
    if (!detail || busy) return;
    setBusy(true);
    setSaved(false);
    setError("");
    setReasonError(false);
    try {
      const result = await apiClient<{ data: { next_id?: number } }>(`${endpoint}/${detail.id}/${action}`, {
        method: "POST", requiresAuth: true, body: JSON.stringify({
          application_id: detail.application?.id,
          ...(["reject", "block", "repair"].includes(action) ? { reason } : {}),
        }),
      });
      setReason("");
      setExpanded(false);
      setQuery({ ...query });
      if (result.data.next_id && !["enable", "disable"].includes(action)) {
        setDetail(undefined);
        setSelected(result.data.next_id);
        return;
      }
      const { data } = await apiClient<{ data: DesignerDetail }>(`${endpoint}/${detail.id}`, { requiresAuth: true });
      setDetail(data);
      setSaved(true);
    } catch (failure) {
      if (failure instanceof ApiError && failure.errors?.reason) setReasonError(true);
      else setError(t("error"));
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Typography role="status">{t("loading")}</Typography>;
  if (!allowed) return <Alert severity="warning">{t("forbidden")}</Alert>;
  return (
    <Stack spacing={2}>
      <Typography variant="h5" component="h1">{t("adminTitle")}</Typography>
      <SellerGuideAdmin />
      <Stack component="form" direction={{ xs: "column", sm: "row" }} spacing={2} onSubmit={search}>
        <TextField name="q" id="designer-search" label={t("search")} defaultValue={initialQuery} />
        <TextField select name="status" id="designer-status" label={t("status")} defaultValue="" sx={{ minWidth: 180 }}>
          <MenuItem value="">{t("allStatuses")}</MenuItem>
          {designerStatuses.map(status => <MenuItem key={status} value={status}>{t(`states.${status}`)}</MenuItem>)}
        </TextField>
        <Button type="submit" variant="contained">{t("searchButton")}</Button>
      </Stack>
      {listError ? <Alert severity="error">{t("error")}</Alert> : !list ? (
        <Typography role="status">{t("loading")}</Typography>
      ) : list.data.length === 0 ? <Typography>{t("empty")}</Typography> : (
        <>
          <TableContainer>
            <Table aria-label={t("adminTitle")}>
              <TableHead><TableRow>
                {["name", "email", "status", "details"].map(key => <TableCell key={key} scope="col">{t(key)}</TableCell>)}
              </TableRow></TableHead>
              <TableBody>{list.data.map(designer => (
                <TableRow key={designer.id}>
                  <TableCell component="th" scope="row">{designer.name}</TableCell>
                  <TableCell><bdi>{designer.email}</bdi></TableCell>
                  <TableCell>{t(`states.${designer.status}`)}{designer.reviewer && <Typography variant="caption" display="block">در حال بررسی توسط {designer.reviewer}</Typography>}</TableCell>
                  <TableCell><Button aria-label={`${t("details")} ${designer.name}`} onClick={() => setSelected(designer.id)}>{t("details")}</Button></TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          </TableContainer>
          {list.last_page > 1 && <Pagination count={list.last_page} page={list.current_page} onChange={(_, page) => setQuery({ ...query, page })} />}
        </>
      )}
      <Dialog open={selected !== undefined} onClose={close} fullWidth maxWidth="sm" aria-labelledby="designer-detail-title">
        <DialogTitle id="designer-detail-title">{detail?.name ?? t("details")}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} aria-busy={busy}>
            {error && <Alert severity="error">{error}</Alert>}
            {saved && <Alert severity="success">{t("saved")}</Alert>}
            {!detail ? !error && <Typography role="status">{t("loading")}</Typography> : (
              <>
                <Avatar src={detail.profile.avatar?.url ?? undefined} alt={t("avatar")} />
                <Stack component="dl" spacing={1} m={0}>
                  {[
                    ["email", detail.email], ["emailVerified", t(detail.email_verified ? "yes" : "no")],
                    ["phone", detail.phone], ["status", t(`states.${detail.status}`)],
                    ["reason", detail.reason], ["terms", t(detail.accepted_current_terms ? "accepted" : "notAccepted")],
                    ["acceptedAt", detail.latest_acceptance ? `${t("termsVersion", { version: detail.latest_acceptance.version })} · ${date(detail.latest_acceptance.accepted_at)}` : null],
                    ["created", date(detail.created_at)], ["updated", date(detail.updated_at)], ["lastLogin", date(detail.last_login_at)],
                  ].map(([label, value]) => (
                    <Stack direction="row" spacing={1} key={label} component="div">
                      <Typography component="dt" fontWeight={700}>{t(label!)}</Typography>
                      <Typography component="dd"><bdi>{value || t("none")}</bdi></Typography>
                    </Stack>
                  ))}
                </Stack>
                {detail.reviewer && <Typography>در حال بررسی توسط {detail.reviewer}</Typography>}
                {detail.has_form && <SellerReview key={detail.id} id={detail.id} />}
                {detail.application && !detail.has_form && (
                  <Stack component="dl" spacing={1} m={0}>
                    <Typography component="dt" fontWeight={700}>{account("apply")}</Typography>
                    <Typography component="dd">{date(detail.application.submitted_at)}</Typography>
                    {(["experience", "plans", "portfolio"] as const).map((field) => (
                      <Box key={field}>
                        <Typography component="dt" fontWeight={700}>{account(field)}</Typography>
                        <Typography component="dd" sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{detail.application?.[field] || t("none")}</Typography>
                      </Box>
                    ))}
                  </Stack>
                )}
                {!editingProfile && detail.profile.translations.fa?.description && (
                  <Box>
                    <Typography fontWeight={700}>{t("about")}</Typography>
                    <Box dangerouslySetInnerHTML={{ __html: detail.profile.translations.fa.description }} />
                  </Box>
                )}
                {!editingProfile && !expanded && hasPermission(permissions, "designers.profile.update") && (
                  <Button onClick={() => setEditingProfile(true)} sx={{ alignSelf: "start" }}>{t("editProfile")}</Button>
                )}
                {!editingProfile && !expanded && hasPermission(permissions, "catalog.products.view") && (
                  <Button href={`${PageUrls.WebsiteDashboard.CatalogProducts}?designer_id=${detail.id}`} sx={{ alignSelf: "start" }}>
                    {t("viewProducts")}
                  </Button>
                )}
                {!editingProfile && !expanded && hasPermission(permissions, "designers.profile.update") && (
                  <DesignerSeoForm key={detail.id} id={detail.id} />
                )}
                {editingProfile && (
                  <DesignerProfileForm initial={detail.profile} languages={detail.languages}
                    admin={{ endpoint: `${endpoint}/${detail.id}/profile`, canPublish: hasPermission(permissions, "designers.profile.publish") }}
                    onDirtyChange={setProfileDirty}
                    onSaved={profile => setDetail(current => current ? { ...current, profile } : current)} />
                )}
                {expanded && (
                  <Stack component="form" spacing={2} onSubmit={(event) => { event.preventDefault(); void transition(decision); }}>
                    <Stack direction="row" flexWrap="wrap">
                      {['تصویر مدرک خوانا نیست', 'اطلاعات بانکی با هویت متقاضی مطابقت ندارد', 'نشانی ناقص است'].map(text =>
                        <Button key={text} onClick={() => setReason(text)}>{text}</Button>)}
                    </Stack>
                    <TextField id="designer-reason" value={reason} onChange={(event) => setReason(event.target.value)}
                      label={t("reason")} multiline required disabled={busy} error={reasonError}
                      helperText={reasonError ? t("invalidField") : undefined} slotProps={{ htmlInput: { maxLength: 2000 } }} />
                    <Button type="submit" variant="contained" color="error" loading={busy}>{t("actions." + decision)}</Button>
                  </Stack>
                )}
              </>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={close} disabled={busy}>{t("close")}</Button>
          {detail && !expanded && !editingProfile && designerTransitions[detail.status].filter(action => hasPermission(permissions, `designers.${action}`)).map(action => (
            <Button key={action} disabled={busy} onClick={() => {
              if (["reject", "repair", "block"].includes(action)) { setDecision(action); setExpanded(true); }
              else void transition(action);
            }}>
              {t(`actions.${action}`)}
            </Button>
          ))}
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
