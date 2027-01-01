"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Alert, Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Stack,
  TableCell, TableRow, TextField, Typography,
} from "@mui/material";
import PanelConfirmDialog from "@/components/panel/PanelConfirmDialog";
import { PanelFormCard } from "@/components/panel/PanelForm";
import { PanelPagination, PanelTable } from "@/components/panel/PanelList";
import { PanelSectionState } from "@/components/panel/PanelSectionState";
import { Link } from "@/i18n/routing";
import apiClient from "@/lib/api-client";
import { PageUrls } from "@/lib/pages";
import { date, endpoint, failure, number, plain, statuses } from "./shared";
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

type Row = {
  id: number; status: string; total: number; buyer: string; created_at: string;
  images: { url: string | null; name: string; quantity: number }[];
  design_stage: string | null; urgent: boolean; manual: boolean; late: boolean; slot_full: boolean; follow_up: boolean; printer: string | null; tracking: string | null;
};
type Data = {
  data: Row[]; current_page: number; last_page: number; total: number;
  attention: { slot: number; follow_up: number; review: number };
  can: { create: boolean; update: boolean; approve: boolean };
};

const EMPTY = { status: "", type: "", from: "", to: "", number: "", urgent: false, late: false, slot: false, follow_up: false };

const BULK = [
  { action: "start", from: "paid", label: panelMessages.ordersList.label, approve: false },
  { action: "approve", from: "processing", label: panelMessages.ordersList.label2, approve: true },
  { action: "deliver", from: "shipped", label: panelMessages.ordersList.label3, approve: false },
];

export default function OrdersList() {
  const panelText = useTranslations("panel.ordersList");
  // The dashboard opens the list already filtered.
  const asked = useSearchParams();
  const [filters, setFilters] = useState(() => ({
    ...EMPTY, status: statuses[asked.get("status") ?? ""] ? asked.get("status")! : "", follow_up: asked.get("follow_up") === "1", number: (asked.get("q") ?? "").replace(/[^0-9]/g, ""),
  }));
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Data>();
  const [error, setError] = useState<unknown>();
  const [retry, setRetry] = useState(0);
  const [selected, setSelected] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [bulk, setBulk] = useState<typeof BULK[number]>();
  const [codes, setCodes] = useState<Record<number, string>>();
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ page: String(page) });
    Object.entries(filters).forEach(([key, value]) => { if (value) query.set(key, value === true ? "1" : String(value)); });
    setError(undefined);
    apiClient<Data>(`${endpoint}?${query}`, { requiresAuth: true, signal: controller.signal, cache: "no-store" })
      .then(setData).catch(error => { if (!controller.signal.aborted) setError(error); });
    return () => controller.abort();
  }, [filters, page, retry]);

  function filter(change: Partial<typeof EMPTY>) {
    setFilters({ ...filters, ...change });
    setPage(1);
    setSelected([]);
  }

  if (error) return <PanelSectionState error={error} retry={() => setRetry(retry + 1)} />;
  if (!data) return <PanelSectionState error={undefined} retry={() => setRetry(retry + 1)} />;

  const chosen = data.data.filter(row => selected.includes(row.id));
  const sending = chosen.filter(row => row.status === "preparing");

  async function run(path: string, body: unknown) {
    setBusy(true);
    setMessage(undefined);
    try {
      const answer = await apiClient<{ results: { id: number; ok: boolean; message: string | null }[] }>(endpoint + path,
        { method: "POST", requiresAuth: true, body: JSON.stringify(body) });
      const failed = answer.results.filter(result => !result.ok);
      setMessage({ ok: !failed.length, text: panelText("text", { length: number.format(answer.results.length - failed.length) })
        + failed.map(result => panelText("text2", { id: plain.format(result.id), message2: result.message ?? "" })).join("") });
      setSelected([]);
      setCodes(undefined);
    } catch (error) {
      setMessage({ ok: false, text: failure(error) });
    } finally {
      setBulk(undefined);
      setBusy(false);
      setRetry(value => value + 1);
    }
  }

  const flag = (key: "urgent" | "late" | "slot" | "follow_up", label: string) => <FormControlLabel label={label}
    control={<Checkbox checked={filters[key]} onChange={(_, checked) => filter({ [key]: checked })} />} />;

  return <Stack spacing={3}>
    <Stack direction="row" gap={1} flexWrap="wrap" useFlexGap>
      {data.can.create && <Button component={Link} href={PageUrls.WebsiteDashboard.OrderNew} variant="contained">{panelText("button")}</Button>}
      <Button component={Link} href={PageUrls.WebsiteDashboard.Printers} variant="outlined">{panelText("button2")}</Button>
    </Stack>
    {data.attention.slot > 0 && <Alert severity="warning" action={<Button onClick={() => filter({ ...EMPTY, slot: true })}>{panelText("action")}</Button>}>

     {panelText("alert")} {number.format(data.attention.slot)} {panelText("alert2")}
    </Alert>}
    {data.attention.follow_up > 0 && <Alert severity="info" action={<Button onClick={() => filter({ ...EMPTY, follow_up: true })}>{panelText("action")}</Button>}>
      {number.format(data.attention.follow_up)} {panelText("alert3")}
    </Alert>}
    {data.attention.review > 0 && <Alert severity="info" action={<Button onClick={() => filter({ ...EMPTY, status: "paid" })}>{panelText("action")}</Button>}>
      {number.format(data.attention.review)} {panelText("alert4")}
    </Alert>}
    <PanelFormCard>
      <Stack spacing={2}>
        <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", lg: "repeat(5, 1fr)" } }}>
          <TextField select label={panelText("status")} value={filters.status} onChange={event => filter({ status: event.target.value })} size="small">
            <MenuItem value="">{panelText("all")}</MenuItem>
            {Object.entries(statuses).map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
          </TextField>
          <TextField select label={panelText("label4")} value={filters.type} onChange={event => filter({ type: event.target.value })} size="small">
            <MenuItem value="">{panelText("all")}</MenuItem>
            <MenuItem value="ready">{panelText("menuItem")}</MenuItem>
            <MenuItem value="custom">{panelText("menuItem2")}</MenuItem>
            <MenuItem value="plain">{panelText("menuItem3")}</MenuItem>
            <MenuItem value="pack">{panelText("menuItem4")}</MenuItem>
          </TextField>
          <TextField type="date" label={panelText("label5")} value={filters.from} onChange={event => filter({ from: event.target.value })}
            size="small" slotProps={{ inputLabel: { shrink: true } }} />
          <TextField type="date" label={panelText("label6")} value={filters.to} onChange={event => filter({ to: event.target.value })}
            size="small" slotProps={{ inputLabel: { shrink: true } }} />
          <TextField label={panelText("label7")} value={filters.number} size="small" inputMode="numeric"
            onChange={event => filter({ number: event.target.value.replace(/[^0-9]/g, "") })} />
        </Box>
        <Stack direction="row" flexWrap="wrap" useFlexGap gap={1} alignItems="center">
          {flag("urgent", panelText("stack"))}{flag("late", panelText("stack2"))}{flag("slot", panelText("stack3"))}{flag("follow_up", panelText("stack4"))}
          <Button onClick={() => filter(EMPTY)}>{panelText("button3")}</Button>
        </Stack>
        {message && <Alert severity={message.ok ? "success" : "warning"}>{message.text}</Alert>}
        {data.can.update && selected.length > 0 && <Stack direction="row" flexWrap="wrap" useFlexGap gap={1} alignItems="center">
          <Typography variant="body2">{number.format(selected.length)} {panelText("typography")}</Typography>
          {BULK.filter(item => (!item.approve || data.can.approve) && chosen.some(row => row.status === item.from)).map(item =>
            <Button key={item.action} variant="outlined" disabled={busy} onClick={() => setBulk(item)}>{item.label}</Button>)}
          {sending.length > 0 && <Button variant="outlined" disabled={busy}
            onClick={() => setCodes(Object.fromEntries(sending.map(row => [row.id, ""])))}>{panelText("button4")}</Button>}
        </Stack>}
        {!data.data.length ? <Alert severity="info">{panelText("alert5")}</Alert>
          : <PanelTable label={panelText("label8")} columns={["", panelText("number"), panelText("date"), panelText("columns"), panelText("columns2"), panelText("columns3"), panelText("status"), panelText("columns4")]}>
            {data.data.map(row => <TableRow key={row.id}>
              <TableCell padding="checkbox">
                {data.can.update && <Checkbox checked={selected.includes(row.id)} slotProps={{ input: { "aria-label": panelText("arialabel", { id: row.id }) } }}
                  onChange={(_, checked) => setSelected(checked ? [...selected, row.id] : selected.filter(id => id !== row.id))} />}
              </TableCell>
              <TableCell><Button component={Link} href={`${PageUrls.WebsiteDashboard.Orders}${row.id}/`}>{plain.format(row.id)}</Button></TableCell>
              <TableCell>{date(row.created_at)}</TableCell>
              <TableCell>{row.buyer}</TableCell>
              <TableCell>
                <Stack direction="row" gap={0.5}>
                  {row.images.map((image, index) => image.url
                    ? <Box key={index} component="img" src={image.url} alt={image.name} title={`${image.name} × ${number.format(image.quantity)}`}
                      sx={{ width: 40, height: 40, objectFit: "cover", borderRadius: 1, border: 1, borderColor: "divider" }} />
                    : <Typography key={index} variant="body2">{image.name} × {number.format(image.quantity)}</Typography>)}
                </Stack>
              </TableCell>
              <TableCell>{number.format(row.total)}</TableCell>
              <TableCell>
                <Stack spacing={0.5} alignItems="flex-start">
                  <Typography variant="body2">{statuses[row.status] ?? row.status}</Typography>
                  {row.design_stage && <Chip size="small" variant="outlined" label={({ contact: panelText("contact"), review: panelText("review"), approved: panelText("approved") } as Record<string, string>)[row.design_stage] ?? panelText("label9")} />}
                  {row.urgent && <Chip size="small" color="error" label={panelText("stack")} />}
                  {row.manual && <Chip size="small" variant="outlined" label={panelText("button")} />}
                  {row.late && <Chip size="small" color="error" variant="outlined" label={panelText("stack2")} />}
                  {row.slot_full && <Chip size="small" color="warning" label={panelText("stack3")} />}
                  {row.follow_up && <Chip size="small" color="info" label={panelText("stack4")} />}
                </Stack>
              </TableCell>
              <TableCell>{row.printer ?? "—"}</TableCell>
            </TableRow>)}
          </PanelTable>}
        <PanelPagination page={data.current_page} count={data.last_page} onPage={next => { setSelected([]); setPage(next); }} />
      </Stack>
    </PanelFormCard>

    <PanelConfirmDialog open={!!bulk} title={bulk?.label ?? ""} busy={busy} cancel={panelText("cancel")} confirm={bulk?.label ?? ""}
      description={panelText("description", { label: bulk?.label ?? "", length2: number.format(chosen.filter(row => row.status === bulk?.from).length), from3: statuses[bulk?.from ?? ""] })}
      onCancel={() => setBulk(undefined)}
      onConfirm={() => void run("/bulk", { action: bulk!.action, orders: chosen.filter(row => row.status === bulk!.from).map(row => ({ id: row.id, from: row.status })) })} />

    <Dialog open={!!codes} onClose={() => { if (!busy) setCodes(undefined); }} fullWidth maxWidth="xs">
      <DialogTitle>{panelText("button4")}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Typography variant="body2">{panelText("typography2")}</Typography>
          {sending.map(row => <TextField key={row.id} label={panelText("label10", { id: plain.format(row.id) })} value={codes?.[row.id] ?? ""}
            onChange={event => setCodes({ ...codes, [row.id]: event.target.value })} />)}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button disabled={busy} onClick={() => setCodes(undefined)}>{panelText("cancel")}</Button>
        <Button variant="contained" disabled={busy || !Object.values(codes ?? {}).some(code => code.trim())}
          onClick={() => void run("/tracking", { rows: Object.entries(codes!).filter(([, code]) => code.trim()).map(([id, code]) => ({ id: Number(id), code: code.trim() })) })}>

         {panelText("button5")}
        </Button>
      </DialogActions>
    </Dialog>
  </Stack>;
}
