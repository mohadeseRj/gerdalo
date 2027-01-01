"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Alert, Button, FormControlLabel, IconButton, Stack, Switch, Tab, TableCell, TableRow, Tabs, Typography } from "@mui/material";
import { ArrowDownward, ArrowUpward } from "@mui/icons-material";
import PanelConfirmDialog from "@/components/panel/PanelConfirmDialog";
import { PanelFormCard } from "@/components/panel/PanelForm";
import { PanelPagination, PanelTable } from "@/components/panel/PanelList";
import { PanelSectionState } from "@/components/panel/PanelSectionState";
import apiClient, { ApiError } from "@/lib/api-client";
import { PageUrls } from "@/lib/pages";
import { Link } from "@/i18n/routing";
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

const endpoint = "/v1/admin/payments";
const number = new Intl.NumberFormat("fa-IR");
const date = (value: string) => new Intl.DateTimeFormat("fa-IR", { dateStyle: "short", timeStyle: "short" }).format(new Date(value));
const filters = [["all", panelMessages.payments.all], ["unknown", panelMessages.payments.filters], ["finance", panelMessages.payments.filters2], ["refund", panelMessages.payments.filters3]] as const;
const results: Record<string, string> = {
  open: panelMessages.payments.open, unknown: panelMessages.payments.unknown, paid: panelMessages.payments.paid, failed: panelMessages.payments.failed, cancelled: panelMessages.payments.cancel, mismatch: panelMessages.payments.mismatch,
};
const statuses: Record<string, string> = {
  pending_payment: panelMessages.payments.pending_payment, checking_payment: panelMessages.payments.checking_payment, finance_review: panelMessages.payments.filters2, paid: panelMessages.payments.paid2,
  processing: panelMessages.payments.processing, needs_revision: panelMessages.payments.needs_revision, preparing: panelMessages.payments.preparing, shipped: panelMessages.payments.shipped, delivered: panelMessages.payments.delivered, cancelled: panelMessages.payments.cancelled,
  refund_due: panelMessages.payments.filters3, refunded: panelMessages.payments.refunded,
};

type Attempt = {
  id: number; order: number; order_status: string; buyer: string; amount: number; gateway: string; reference: string | null;
  tracking: string | null; result: string; error: string | null; reported_amount: number | null; reported_unit: string | null;
  duplicate: boolean; created_at: string; result_at: string | null;
};
type Data = {
  data: Attempt[]; current_page: number; last_page: number; can: { inquire: boolean; refund: boolean };
  warnings: { gateway: string; count: number; error: string; at: string }[];
};
type Gateway = { key: string; name: string; is_active: boolean };

const failure = (error: unknown) => error instanceof ApiError && !error.status ? panelMessages.payments.failure
  : error instanceof ApiError && error.status === 403 ? panelMessages.payments.failure2 : panelMessages.payments.failed2;

export default function Payments() {
  const panelText = useTranslations("panel.payments");
  const asked = useSearchParams().get("filter");
  const [filter, setFilter] = useState<string>(() => filters.some(([value]) => value === asked) ? asked! : "all");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Data>();
  const [error, setError] = useState<unknown>();
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [refunding, setRefunding] = useState<Attempt>();
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();

  useEffect(() => {
    const controller = new AbortController();
    setError(undefined);
    apiClient<Data>(`${endpoint}?filter=${filter}&page=${page}`, { requiresAuth: true, signal: controller.signal, cache: "no-store" })
      .then(setData).catch(error => { if (!controller.signal.aborted) setError(error); });
    return () => controller.abort();
  }, [filter, page, retry]);

  if (error || !data) return <PanelSectionState error={error} retry={() => setRetry(retry + 1)} />;

  // The list is read again after every action: a colleague may have decided first.
  async function act(path: string, done: (status: string) => string) {
    setBusy(true);
    setMessage(undefined);
    try {
      const answer = await apiClient<{ order_status: string }>(endpoint + path, { method: "POST", requiresAuth: true });
      setMessage({ ok: true, text: done(statuses[answer.order_status] ?? answer.order_status) });
    } catch (error) {
      setMessage({ ok: false, text: failure(error) });
    } finally {
      setRefunding(undefined);
      setBusy(false);
      setRetry(value => value + 1);
    }
  }

  return <Stack spacing={3}>
    {data.warnings.map(warning => <Alert key={warning.gateway} severity="warning">
      {warning.gateway}: {number.format(warning.count)} {panelText("alert")} {date(warning.at)}: <bdi>{warning.error}</bdi>
    </Alert>)}
    <PanelFormCard>
      <Stack spacing={2}>
        <Typography>{panelText("typography")}</Typography>
        <Tabs value={filter} onChange={(_, value: string) => { setData(undefined); setFilter(value); setPage(1); }} variant="scrollable" allowScrollButtonsMobile>
          {filters.map(([value, label]) => <Tab key={value} value={value} label={label} />)}
        </Tabs>
        {message && <Alert severity={message.ok ? "success" : "error"}>{message.text}</Alert>}
        {!data.data.length ? <Alert severity="info">{panelText("alert2")}</Alert>
          : <PanelTable label={panelText("label")} columns={[panelText("columns"), panelText("columns2"), panelText("columns3"), panelText("columns4"), panelText("columns5"), panelText("columns6"), panelText("columns7"), panelText("columns8"), ""]}>
            {data.data.map(row => <TableRow key={row.id}>
              <TableCell><Button component={Link} href={`${PageUrls.WebsiteDashboard.Orders}${row.order}/`}>{number.format(row.order)}</Button></TableCell>
              <TableCell>{row.buyer}</TableCell>
              <TableCell>
                {number.format(row.amount)}
                {row.result === "mismatch" && row.reported_amount !== null && <Typography variant="body2" color="error">

                 {panelText("typography2")} {number.format(row.reported_amount)} {row.reported_unit === "IRR" ? panelText("typography3") : panelText("toman")}
                </Typography>}
              </TableCell>
              <TableCell>{row.gateway}</TableCell>
              <TableCell>
                <bdi>{row.reference ?? "—"}</bdi>
                {row.tracking && <Typography variant="body2"><bdi>{row.tracking}</bdi></Typography>}
              </TableCell>
              <TableCell>
                {results[row.result] ?? row.result}
                {row.duplicate && <Typography variant="body2" color="error">{panelText("typography4")}</Typography>}
                {row.error && <Typography variant="body2" color="text.secondary"><bdi>{row.error}</bdi></Typography>}
              </TableCell>
              <TableCell>{statuses[row.order_status] ?? row.order_status}</TableCell>
              <TableCell>{date(row.created_at)}</TableCell>
              <TableCell>
                {data.can.inquire && row.result !== "paid" && <Button disabled={busy}
                  onClick={() => void act(`/${row.id}/inquire`, status => panelText("onClick", { status: status }))}>{panelText("button")}</Button>}
                {data.can.refund && row.order_status === "finance_review" && row.result === "mismatch" && <Button color="error" disabled={busy}
                  onClick={() => setRefunding(row)}>{panelText("button2")}</Button>}
              </TableCell>
            </TableRow>)}
          </PanelTable>}
        <PanelPagination page={data.current_page} count={data.last_page} onPage={setPage} />
      </Stack>
    </PanelFormCard>
    <GatewaySettings />
    <PanelConfirmDialog open={!!refunding} title={panelText("title")} busy={busy} cancel={panelText("cancel")} confirm={panelText("title")}
      description={panelText("description", { order: number.format(refunding?.order ?? 0), value2: number.format(refunding?.reported_amount ?? 0), value3: refunding?.reported_unit === "IRR" ? panelText("rial") : panelText("toman") })}
      onCancel={() => setRefunding(undefined)}
      onConfirm={() => void act(`/orders/${refunding!.order}/refund`, status => panelText("onConfirm", { status: status }))} />
  </Stack>;
}

/** Which gateways buyers see, and in which order (F-420). Hidden without the settings permission. */
function GatewaySettings() {
  const panelText = useTranslations("panel.payments");
  const [list, setList] = useState<Gateway[]>();
  const [editable, setEditable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();
  const [hidden, setHidden] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    apiClient<{ gateways: Gateway[]; editable: boolean }>(`${endpoint}/gateways`, { requiresAuth: true, cache: "no-store" })
      .then(answer => { setList(answer.gateways); setEditable(answer.editable); setMessage(undefined); })
      .catch(error => {
        if (error instanceof ApiError && error.status === 403) setHidden(true);
        else setMessage({ ok: false, text: failure(error) });
      });
  }, [retry]);

  if (hidden) return null;

  const change = (next: Gateway[]) => { setList(next); setMessage(undefined); };
  function move(index: number, step: number) {
    const next = [...list!];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    change(next);
  }
  async function save() {
    setBusy(true);
    try {
      await apiClient(`${endpoint}/gateways`, { method: "PUT", requiresAuth: true, body: JSON.stringify({ gateways: list }) });
      setMessage({ ok: true, text: panelText("text") });
    } catch (error) {
      setMessage({ ok: false, text: error instanceof ApiError && error.errors?.gateways ? error.errors.gateways[0] : failure(error) });
    } finally {
      setBusy(false);
    }
  }

  return <PanelFormCard>
    <Stack spacing={2}>
      <Typography variant="h6">{panelText("typography5")}</Typography>
      <Typography variant="body2" color="text.secondary">{panelText("typography6")}</Typography>
      {list && !list.length && <Alert severity="warning">{panelText("alert3")}</Alert>}
      {list?.map((item, index) => <Stack key={item.key} direction="row" alignItems="center" gap={1}>
        <FormControlLabel sx={{ flex: 1 }} label={item.name} control={<Switch checked={item.is_active} disabled={!editable || busy}
          onChange={(_, checked) => change(list.map(row => row.key === item.key ? { ...row, is_active: checked } : row))} />} />
        {editable && <>
          <IconButton aria-label={panelText("arialabel", { name: item.name })} disabled={busy || index === 0} onClick={() => move(index, -1)}><ArrowUpward /></IconButton>
          <IconButton aria-label={panelText("arialabel2", { name: item.name })} disabled={busy || index === list.length - 1} onClick={() => move(index, 1)}><ArrowDownward /></IconButton>
        </>}
      </Stack>)}
      {message && <Alert severity={message.ok ? "success" : "error"}
        action={!list && <Button onClick={() => setRetry(retry + 1)}>{panelText("retry")}</Button>}>{message.text}</Alert>}
      {editable && !!list?.length && <Button variant="contained" disabled={busy} onClick={() => void save()} sx={{ alignSelf: "flex-start" }}>{panelText("button3")}</Button>}
    </Stack>
  </PanelFormCard>;
}
