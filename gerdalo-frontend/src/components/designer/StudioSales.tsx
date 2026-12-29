"use client";

import { useState, type FormEvent } from "react";
import { Alert, Box, Button, MenuItem, Stack, TextField, Typography } from "@mui/material";
import { useFormatter, useTranslations } from "next-intl";
import { PanelFormCard } from "@/components/panel/PanelForm";
import apiClient from "@/lib/api-client";
import { designerEndpoint } from "@/services/designerService";

type Totals = { units: number; income: number };
type Design = Totals & { name: string; favorites: number };
export type Report = {
  current: Totals; previous: Totals; views: number; collections: { name: string; views: number }[];
  designs: Design[]; models: (Totals & { name: string })[]; ready: Totals; custom: Totals;
  chart: (Totals & { date: string })[];
  dashboard: { month: Totals; debt: number; available: number; states: Record<string, number>;
    jobs: number[]; payout: boolean; top: (Totals & { name: string })[] };
};

export default function StudioSales({ initial }: { initial: Report }) {
  const t = useTranslations("studio");
  const fmt = useFormatter();
  const [report, setReport] = useState(initial);
  const [days, setDays] = useState("30");
  const [group, setGroup] = useState("day");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams({ days, group });
    const data = new FormData(event.currentTarget);
    if (days === "custom") {
      params.set("start", String(data.get("start")));
      params.set("end", String(data.get("end")));
    }
    setBusy(true);
    setError(false);
    try {
      const result = await apiClient<{ data: Report }>(designerEndpoint + "/sales?" + params, { requiresAuth: true, cache: "no-store" });
      setReport(result.data);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  const total = (row: Totals) => fmt.number(row.units) + " " + t("units") + " · " + fmt.number(row.income) + " " + t("toman");
  const maximum = Math.max(1, ...report.chart.map(row => row.units));
  return <Stack spacing={2}>
    <Typography variant="h5" component="h1">{t("sales")}</Typography>
    <Stack component="form" onSubmit={submit} direction={{ xs: "column", md: "row" }} spacing={2}>
      <TextField select value={days} onChange={event => setDays(event.target.value)} aria-label={t("sales")}>
        {[7, 30, 90].map(n => <MenuItem key={n} value={String(n)}>{fmt.number(n)} {t("dayCount")}</MenuItem>)}
        <MenuItem value="all">{t("allTime")}</MenuItem>
        <MenuItem value="custom">{t("customDates")}</MenuItem>
      </TextField>
      {days === "custom" && ["start", "end"].map(name => <TextField key={name} name={name} type="date" required
        label={t(name === "start" ? "from" : "to")} slotProps={{ inputLabel: { shrink: true } }} />)}
      <TextField select value={group} onChange={event => setGroup(event.target.value)}>
        <MenuItem value="day">{t("daily")}</MenuItem>
        <MenuItem value="month">{t("monthly")}</MenuItem>
      </TextField>
      <Button type="submit" variant="contained" loading={busy}>{t("show")}</Button>
    </Stack>
    {error && <Alert severity="error">{t("error")}</Alert>}
    <PanelFormCard>
      <Typography variant="h6">{total(report.current)}</Typography>
      <Typography>{t("previousRange")} · {total(report.previous)}</Typography>
      <Typography>{t("profileViews")} · {fmt.number(report.views)}</Typography>
      {report.collections.map((row, i) => <Typography key={i}>{t("collectionViews")} · {row.name} · {fmt.number(row.views)}</Typography>)}
    </PanelFormCard>
    <PanelFormCard>
      {!report.chart.length && <Typography>{t("noSales")}</Typography>}
      {report.chart.map(row => <Stack key={row.date} direction="row" spacing={1} alignItems="center">
        <Typography dir="ltr">{row.date}</Typography>
        <Box sx={{ flex: 1 }}><Box sx={{ height: 12, bgcolor: "primary.main", width: row.units / maximum * 100 + "%" }} /></Box>
        <Typography>{fmt.number(row.units)}</Typography>
      </Stack>)}
    </PanelFormCard>
    <PanelFormCard>
      <Typography variant="h6">{t("designs")}</Typography>
      {report.designs.map((row, i) => <Typography key={i}>{row.name} · {total(row)} · {t("favorites")} {fmt.number(row.favorites)}</Typography>)}
    </PanelFormCard>
    <PanelFormCard>
      <Typography variant="h6">{t("models")}</Typography>
      {report.models.map((row, i) => <Typography key={i}>{row.name} · {fmt.number(row.units)}</Typography>)}
      <Typography variant="h6">{t("saleType")}</Typography>
      <Typography>{t("ready")} · {total(report.ready)}</Typography>
      <Typography>{t("personalized")} · {total(report.custom)}</Typography>
    </PanelFormCard>
  </Stack>;
}
