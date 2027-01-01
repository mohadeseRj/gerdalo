"use client";

import { useEffect, useState } from "react";
import { Alert, Button, Stack, Tab, TableCell, TableRow, Tabs, TextField, Typography } from "@mui/material";
import { PanelFormCard } from "@/components/panel/PanelForm";
import { PanelTable } from "@/components/panel/PanelList";
import { PanelSectionState } from "@/components/panel/PanelSectionState";
import apiClient from "@/lib/api-client";
import { formatMarketplaceDate } from "@/lib/marketplace-format";
import { authService } from "@/services/auth.service";
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

const endpoint = "/v1/admin/reports";
const number = new Intl.NumberFormat("fa-IR");
const plain = new Intl.NumberFormat("fa-IR", { useGrouping: false });
const digits = (value: string) => value.replace(/[0-9]/g, digit => plain.format(Number(digit)));
const day = (ago: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" }).format(new Date(Date.now() - ago * 86_400_000));

type Table = { title: string; columns: string[]; rows: (number | string)[][] };
type Report = { tables: Table[]; warning: string | null };
type Kinds = { kinds: { key: string; name: string }[]; export: boolean };

function cell(value: number | string, column: string) {
  if (typeof value === "number") return column.startsWith(panelMessages.reports.number) ? plain.format(value) : number.format(value);
  return /^\d{4}\/\d{2}\/\d{2}$/.test(value) ? digits(value) : value;
}

/** The four reports with a range of days and their Excel files (F-416). */
export default function Reports() {
  const panelText = useTranslations("panel.reports");
  const [kinds, setKinds] = useState<Kinds>();
  const [kind, setKind] = useState<string>();
  const [range, setRange] = useState(() => ({ from: day(29), to: day(0) }));
  const [report, setReport] = useState<Report>();
  const [error, setError] = useState<unknown>();
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const valid = !!range.from && !!range.to && range.from <= range.to;
  const query = new URLSearchParams(range).toString();

  useEffect(() => {
    const controller = new AbortController();
    setError(undefined);
    apiClient<Kinds>(endpoint, { requiresAuth: true, signal: controller.signal, cache: "no-store" })
      .then(result => { setKinds(result); setKind(current => current ?? result.kinds[0]?.key); })
      .catch(error => { if (!controller.signal.aborted) setError(error); });
    return () => controller.abort();
  }, [retry]);

  useEffect(() => {
    if (!kind || !valid) return;
    const controller = new AbortController();
    setError(undefined);
    setReport(undefined);
    setFailed(false);
    apiClient<Report>(`${endpoint}/${kind}?${query}`, { requiresAuth: true, signal: controller.signal, cache: "no-store" })
      .then(setReport).catch(error => { if (!controller.signal.aborted) setError(error); });
    return () => controller.abort();
  }, [kind, query, valid, retry]);

  if (!kinds) return <PanelSectionState error={error} retry={() => setRetry(retry + 1)} />;

  async function download() {
    setBusy(true);
    setFailed(false);
    try {
      const response = await fetch((process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api") + `${endpoint}/${kind}/export?${query}`,
        { headers: { Authorization: "Bearer " + authService.getToken() }, cache: "no-store" });
      if (!response.ok) throw new Error();
      const href = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = href;
      link.download = `report-${kind}-${range.from}-${range.to}.xlsx`;
      link.click();
      URL.revokeObjectURL(href);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return <Stack spacing={3}>
    <PanelFormCard>
      <Stack spacing={2}>
        <Tabs value={kind} variant="scrollable" allowScrollButtonsMobile onChange={(_, value: string) => { setReport(undefined); setKind(value); }}>
          {kinds.kinds.map(item => <Tab key={item.key} value={item.key} label={item.name} />)}
        </Tabs>
        <Stack direction={{ xs: "column", sm: "row" }} gap={2} alignItems={{ sm: "flex-start" }}>
          {([["from", panelText("stack")], ["to", panelText("stack2")]] as const).map(([key, label]) => (
            <TextField key={key} type="date" size="small" label={label} value={range[key]} slotProps={{ inputLabel: { shrink: true } }}
              helperText={range[key] ? formatMarketplaceDate(range[key], "fa") : panelText("helperText")}
              onChange={event => setRange({ ...range, [key]: event.target.value })} />
          ))}
          {kinds.export && <Button variant="contained" disabled={busy || !valid || !report} onClick={download}>{panelText("button")}</Button>}
        </Stack>
        {!valid && <Alert severity="info">{panelText("alert")}</Alert>}
        {failed && <Alert severity="error">{panelText("alert2")}</Alert>}
      </Stack>
    </PanelFormCard>
    {valid && !report && <PanelSectionState error={error} retry={() => setRetry(retry + 1)} />}
    {valid && report?.warning && <Alert severity="warning">{report.warning}</Alert>}
    {valid && report?.tables.map(table => <PanelFormCard key={table.title}>
      <Typography variant="h6" component="h2" sx={{ mb: 1 }}>{table.title}</Typography>
      {!table.rows.length ? <Alert severity="info">{panelText("alert3")}</Alert>
        : <PanelTable label={table.title} columns={table.columns}>
          {table.rows.map((row, index) => <TableRow key={index}>
            {row.map((value, column) => <TableCell key={column}>{cell(value, table.columns[column])}</TableCell>)}
          </TableRow>)}
        </PanelTable>}
    </PanelFormCard>)}
  </Stack>;
}
