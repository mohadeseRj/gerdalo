"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, Tab, TableCell, TableRow, Tabs, TextField, Typography,
} from "@mui/material";
import { PanelFormCard } from "@/components/panel/PanelForm";
import { PanelPagination, PanelTable } from "@/components/panel/PanelList";
import { PanelSectionState } from "@/components/panel/PanelSectionState";
import apiClient, { ApiError } from "@/lib/api-client";
import { formatMarketplaceDate, normalizeDigits } from "@/lib/marketplace-format";
import type { EarningRow, PayoutStatus } from "@/services/earningsService";
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

const endpoint = "/v1/admin/settlements";
const number = new Intl.NumberFormat("fa-IR");
const toman = (value: number) => panelMessages.settlements.toman.replace("{value}", () => String(number.format(value)));
const when = (value: string) => formatMarketplaceDate(value, "fa-IR", true);
const tabs = [["payouts", panelMessages.settlements.tabs], ["bank-changes", panelMessages.settlements.tabs2], ["holds", panelMessages.settlements.tabs3], ["designers", panelMessages.settlements.tabs4]] as const;
type TabKey = typeof tabs[number][0];

const payoutStatuses: Record<PayoutStatus, string> = {
  pending: panelMessages.settlements.pendingReview, transferring: panelMessages.settlements.transferring, paid: panelMessages.settlements.paid, rejected: panelMessages.settlements.rejected, cancelled: panelMessages.settlements.cancelled,
};

type Payout = {
  id: number; designer: string; holder: string; iban: string; amount: number; status: PayoutStatus; reason: string | null;
  date: string | null; tracking: string | null; at: string; bank_change: boolean; items: EarningRow[];
};
type Bank = { iban: string; card: string; holder: string };
type Change = { id: number; designer: string; at: string; previous: Bank | null; next: Bank };
type Flagged = EarningRow & {
  designer: string; reasons: string[]; days: number; kept: boolean; invoice: number; release_at: string | null;
};
type HeldWork = { id: number; name: string; designer: string; reason: string; pending: number; at: string };
type Designer = {
  id: number; name: string; status: string;
  balances: { pending: number; available: number; settling: number; paid: number; debt: number; owed: number };
  debt: { initial: number; remaining: number; deducted: number } | null;
  stop_request: { at: string; note: string | null; open_orders: number } | null;
};
type Page<T> = { data: T[]; current_page?: number; last_page?: number };

type Field = { key: string; label: string; type?: string; multiline?: boolean };
type Action = { title: string; text: ReactNode; fields?: Field[]; path: string; body?: Record<string, unknown>; confirm: string };

const failure = (error: unknown) => {
  if (!(error instanceof ApiError)) return panelMessages.settlements.failed;
  if (!error.status) return panelMessages.settlements.failure;
  if (error.status === 403) return panelMessages.settlements.failure2;
  if (error.status === 409) return panelMessages.settlements.failure3;
  return Object.values(error.errors ?? {})[0]?.[0] ?? panelMessages.settlements.failure4;
};

export default function Settlements() {
  const panelText = useTranslations("panel.settlements");
  const asked = useSearchParams().get("tab");
  const [tab, setTab] = useState<TabKey>(() => tabs.find(([key]) => key === asked)?.[0] ?? "payouts");
  const [status, setStatus] = useState("open");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ tab: TabKey; body: unknown }>();
  const [error, setError] = useState<unknown>();
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [action, setAction] = useState<Action>();
  const [values, setValues] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();

  useEffect(() => {
    const controller = new AbortController();
    setError(undefined);
    const query = tab === "payouts" ? `?status=${status}&page=${page}` : tab === "designers" ? `?page=${page}&q=${encodeURIComponent(search.trim())}` : "";
    apiClient<unknown>(`${endpoint}/${tab}${query}`, { requiresAuth: true, signal: controller.signal, cache: "no-store" })
      .then(body => setData({ tab, body })).catch(error => { if (!controller.signal.aborted) setError(error); });
    return () => controller.abort();
  }, [tab, status, search, page, retry]);

  const open = (next: Action) => {
    setValues(next.fields?.some(field => field.key === "date") ? { date: new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" }).format(new Date()) } : {});
    setMessage(undefined);
    setAction(next);
  };

  // The list is read again after every action: the designer or a colleague may have acted first.
  async function run(path: string, body?: Record<string, unknown>) {
    setBusy(true);
    setMessage(undefined);
    try {
      await apiClient(endpoint + path, { method: "POST", requiresAuth: true, ...(body ? { body: JSON.stringify(body) } : {}) });
      setMessage({ ok: true, text: panelText("text") });
      setAction(undefined);
    } catch (error) {
      setMessage({ ok: false, text: failure(error) });
      if (error instanceof ApiError && error.status === 409) setAction(undefined);
    } finally {
      setBusy(false);
      setRetry(value => value + 1);
    }
  }

  function submit() {
    if (!action) return;
    const typed = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, normalizeDigits(value).trim()]));
    void run(action.path, { ...action.body, ...typed });
  }

  const body = data?.tab === tab ? data.body : undefined;

  return <Stack spacing={3}>
    <Tabs value={tab} variant="scrollable" allowScrollButtonsMobile onChange={(_, value: TabKey) => { setTab(value); setPage(1); setMessage(undefined); }}>
      {tabs.map(([key, label]) => <Tab key={key} value={key} label={label} />)}
    </Tabs>
    {message && !action && <Alert severity={message.ok ? "success" : "error"}>{message.text}</Alert>}
    {tab === "payouts" && <TextField select size="small" label={panelText("status")} value={status} sx={{ maxWidth: 260 }}
      onChange={event => { setStatus(event.target.value); setPage(1); setData(undefined); }}>
      <MenuItem value="open">{panelText("menuItem")}</MenuItem>
      {(["paid", "rejected", "cancelled"] as const).map(key => <MenuItem key={key} value={key}>{payoutStatuses[key]}</MenuItem>)}
    </TextField>}

    {tab === "designers" && <TextField size="small" label={panelText("label")} value={search} sx={{ maxWidth: 360 }}
      onChange={event => { setSearch(event.target.value); setPage(1); }} />}

    {!body || error ? <PanelSectionState error={error} retry={() => setRetry(retry + 1)} /> : <>
      {tab === "payouts" && <Payouts list={body as Page<Payout>} busy={busy} run={run} open={open} />}
      {tab === "bank-changes" && <Changes list={body as Page<Change>} open={open} />}
      {tab === "holds" && <Holds list={body as { flagged: Flagged[]; works: HeldWork[] }} busy={busy} run={run} />}
      {tab === "designers" && <Designers list={body as Page<Designer>} open={open} />}
      <PanelPagination page={page} count={(body as Page<unknown>).last_page ?? 1} onPage={setPage} />
    </>}

    <Dialog open={!!action} onClose={() => { if (!busy) setAction(undefined); }} fullWidth maxWidth="xs">
      <DialogTitle>{action?.title}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Typography component="div">{action?.text}</Typography>
          {action?.fields?.map(field => <TextField key={field.key} label={field.label} type={field.type} multiline={field.multiline}
            InputLabelProps={field.type === "date" ? { shrink: true } : undefined} value={values[field.key] ?? ""}
            onChange={event => setValues(current => ({ ...current, [field.key]: event.target.value }))} />)}
          {message && !message.ok && <Alert severity="error">{message.text}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button disabled={busy} onClick={() => setAction(undefined)}>{panelText("cancel")}</Button>
        <Button variant="contained" disabled={busy || action?.fields?.some(field => !values[field.key]?.trim())} onClick={submit}>{action?.confirm}</Button>
      </DialogActions>
    </Dialog>
  </Stack>;
}

const itemName = (item: EarningRow) => item.kind === "fee" ? panelMessages.settlements.itemName.replace("{job}", () => String(number.format(item.job ?? 0))) : item.name || panelMessages.settlements.itemName2;

function Payouts({ list, busy, run, open }: {
  list: Page<Payout>; busy: boolean; run: (path: string) => Promise<void>; open: (action: Action) => void;
}) {
  const panelText = useTranslations("panel.settlements");
  if (!list.data.length) return <Alert severity="info">{panelText("alert")}</Alert>;
  return <>{list.data.map(payout => {
    const sum = payout.items.reduce((total, item) => total + item.share - item.debt, 0);
    return <PanelFormCard key={payout.id}>
      <Stack spacing={1.5}>
        <Typography variant="h6">{payout.designer} · {toman(payout.amount)}</Typography>
        <Typography variant="body2">{payoutStatuses[payout.status]} · {when(payout.at)}</Typography>
        <Typography>{panelText("typography")} {payout.holder} {panelText("typography2")} <bdi dir="ltr" style={{ overflowWrap: "anywhere" }}>{payout.iban}</bdi></Typography>
        {payout.bank_change && <Alert severity="warning">{panelText("alert2")}</Alert>}
        {payout.date && <Typography>{panelText("typography3")} {formatMarketplaceDate(payout.date, "fa-IR")} {panelText("typography4")} <bdi>{payout.tracking}</bdi></Typography>}
        {payout.reason && <Typography>{panelText("typography5")} {payout.reason}</Typography>}
        {payout.items.length > 0 && <PanelTable label={panelText("label2")} columns={[panelText("columns"), panelText("columns2"), panelText("columns3"), panelText("columns4"), panelText("columns5"), panelText("columns6")]}>
          {payout.items.map(item => <TableRow key={item.id}>
            <TableCell>{itemName(item)}</TableCell><TableCell>{number.format(item.order)}</TableCell>
            <TableCell>{number.format(item.quantity)}</TableCell><TableCell>{item.shown === null ? "—" : toman(item.shown)}</TableCell>
            <TableCell>{toman(item.share)}</TableCell><TableCell>{toman(item.debt)}</TableCell>
          </TableRow>)}
        </PanelTable>}
        {(payout.status === "pending" || payout.status === "transferring") && <>
          {sum !== payout.amount && <Typography variant="body2">{panelText("typography6")} <bdi dir="ltr">{number.format(payout.amount - sum)}</bdi> {panelText("toman2")}</Typography>}
          <Stack direction="row" gap={1} flexWrap="wrap">
            {payout.status === "pending" && <Button variant="contained" disabled={busy} onClick={() => run(`/payouts/${payout.id}/start`)}>{panelText("button")}</Button>}
            {payout.status === "transferring" && <Button variant="contained" disabled={busy} onClick={() => open({
              title: panelText("title"), text: panelText("text2", { amount: toman(payout.amount), holder2: payout.holder }), confirm: panelText("submit"), path: `/payouts/${payout.id}/paid`,
              fields: [{ key: "date", label: panelText("label3"), type: "date" }, { key: "tracking", label: panelText("label4") }],
            })}>{panelText("title")}</Button>}
            <Button color="error" disabled={busy} onClick={() => open({
              title: panelText("title2"), text: panelText("text3", { amount: toman(payout.amount), designer2: payout.designer }), confirm: panelText("title2"),
              path: `/payouts/${payout.id}/reject`, fields: [{ key: "reason", label: panelText("label5"), multiline: true }],
            })}>{panelText("reject")}</Button>
          </Stack>
        </>}
      </Stack>
    </PanelFormCard>;
  })}</>;
}

function Changes({ list, open }: { list: Page<Change>; open: (action: Action) => void }) {
  const panelText = useTranslations("panel.settlements");
  if (!list.data.length) return <Alert severity="info">{panelText("alert3")}</Alert>;
  const bank = (label: string, value: Bank | null) => <Stack sx={{ flex: 1, minWidth: 0 }}>
    <Typography fontWeight={700}>{label}</Typography>
    {value ? <>
      <Typography>{value.holder}</Typography>
      <Typography sx={{ overflowWrap: "anywhere" }}><bdi dir="ltr">{value.iban}</bdi></Typography>
      <Typography><bdi dir="ltr">{value.card}</bdi></Typography>
    </> : <Typography>{panelText("bank")}</Typography>}
  </Stack>;
  return <>{list.data.map(change => <PanelFormCard key={change.id}>
    <Stack spacing={1.5}>
      <Typography variant="h6">{change.designer} · {when(change.at)}</Typography>
      <Stack direction={{ xs: "column", sm: "row" }} gap={2}>{bank(panelText("stack"), change.previous)}{bank(panelText("stack2"), change.next)}</Stack>
      <Stack direction="row" gap={1}>
        <Button variant="contained" onClick={() => open({ title: panelText("title3"), text: change.designer, confirm: panelText("approve"), path: `/bank-changes/${change.id}/approve` })}>{panelText("approve")}</Button>
        <Button color="error" onClick={() => open({
          title: panelText("title4"), text: change.designer, confirm: panelText("reject"), path: `/bank-changes/${change.id}/reject`,
          fields: [{ key: "reason", label: panelText("label5"), multiline: true }],
        })}>{panelText("reject")}</Button>
      </Stack>
    </Stack>
  </PanelFormCard>)}</>;
}

function Holds({ list, busy, run }: { list: { flagged: Flagged[]; works: HeldWork[] }; busy: boolean; run: (path: string) => Promise<void> }) {
  const panelText = useTranslations("panel.settlements");
  if (!list.flagged.length && !list.works.length) return <Alert severity="info">{panelText("alert4")}</Alert>;
  const reasons: Record<string, string> = { share: panelText("share"), bulk: panelText("bulk") };
  return <>
    {list.flagged.map(item => <PanelFormCard key={item.id}>
      <Stack spacing={1}>
        <Typography variant="h6">{item.designer} · {itemName(item)} {panelText("typography7")} {number.format(item.order)}</Typography>
        <Typography>{panelText("typography8")} {toman(item.share)} {panelText("typography9")} {toman(item.invoice)} · {number.format(item.quantity)} {panelText("typography10")}</Typography>
        <Typography>{item.reasons.map(reason => reasons[reason] ?? reason).join("، ")}</Typography>
        <Typography variant="body2">{item.kept ? panelText("typography11") : item.release_at
          ? panelText("typography12", { value: when(item.release_at) }) : panelText("typography13", { days: number.format(item.days) })}</Typography>
        <Stack direction="row" gap={1}>
          <Button variant="contained" disabled={busy} onClick={() => run(`/holds/${item.id}/release`)}>{panelText("button2")}</Button>
          {!item.kept && <Button disabled={busy} onClick={() => run(`/holds/${item.id}/keep`)}>{panelText("button3")}</Button>}
        </Stack>
      </Stack>
    </PanelFormCard>)}
    {list.works.map(work => <PanelFormCard key={work.id}>
      <Stack spacing={1} alignItems="flex-start">
        <Typography variant="h6">{panelText("typography14")} {work.name} · {work.designer}</Typography>
        <Typography>{work.reason}</Typography>
        <Typography>{panelText("typography15")} {toman(work.pending)}</Typography>
        <Button variant="contained" disabled={busy} onClick={() => run(`/works/${work.id}/release-income`)}>{panelText("button4")}</Button>
      </Stack>
    </PanelFormCard>)}
  </>;
}

function Designers({ list, open }: { list: Page<Designer>; open: (action: Action) => void }) {
  const panelText = useTranslations("panel.settlements");
  if (!list.data.length) return <Alert severity="info">{panelText("alert5")}</Alert>;
  return <>{list.data.map(designer => <PanelFormCard key={designer.id}>
    <Stack spacing={1}>
      <Typography variant="h6">{designer.name}{designer.status === "disabled" ? panelText("typography16") : ""}</Typography>
      <Typography>{panelText("typography17")} {toman(designer.balances.pending)} {panelText("typography18")} {toman(designer.balances.available)} {panelText("typography19")} {toman(designer.balances.settling)} {panelText("typography20")} {toman(designer.balances.paid)}</Typography>
      {designer.balances.owed > 0 && <Typography>{panelText("typography21")} {toman(designer.balances.owed)}</Typography>}
      {designer.debt && <Typography>{panelText("typography22")} {toman(designer.debt.initial)} {panelText("typography23")} {toman(designer.debt.deducted)} {panelText("typography24")} {toman(designer.debt.remaining)}</Typography>}
      {designer.stop_request && <Alert severity="warning">

       {panelText("alert6")} {when(designer.stop_request.at)} {panelText("alert7")} {number.format(designer.stop_request.open_orders)}
        {designer.stop_request.note ? ` · ${designer.stop_request.note}` : ""}{panelText("alert8")}
      </Alert>}
      <Stack direction="row" gap={1} flexWrap="wrap">
        {designer.debt && designer.debt.remaining > 0 && <Button onClick={() => open({
          title: panelText("title5"), text: panelText("text4", { remaining: toman(designer.debt!.remaining) }), confirm: panelText("confirm"),
          path: `/designers/${designer.id}/waive`, body: { remaining: designer.debt!.remaining }, fields: [{ key: "reason", label: panelText("label5"), multiline: true }],
        })}>{panelText("button5")}</Button>}
        <Button onClick={() => open({
          title: panelText("title6"), text: panelText("text5"), confirm: panelText("submit"),
          path: `/designers/${designer.id}/adjust`, body: { key: crypto.randomUUID() },
          fields: [{ key: "amount", label: panelText("label6") }, { key: "reason", label: panelText("label5"), multiline: true }],
        })}>{panelText("button6")}</Button>
      </Stack>
    </Stack>
  </PanelFormCard>)}</>;
}
