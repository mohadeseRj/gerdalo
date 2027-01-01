"use client";

import { useEffect, useState } from "react";
import { Alert, Box, Button, Chip, Stack, Typography } from "@mui/material";
import { PanelFormCard } from "@/components/panel/PanelForm";
import { PanelSectionState } from "@/components/panel/PanelSectionState";
import { Link } from "@/i18n/routing";
import apiClient from "@/lib/api-client";
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

type Task = { key: string; label: string; count: number; overdue: number; link: string };
type Summary = { orders: number; sales: number | null; failed_payments: number; new_users: number };
type Data = {
  tasks: Task[]; summary: { today: Summary; month: Summary };
  totals: { users: number; designers: number; products: number; orders: number };
  setup: { label: string; link: string }[];
};

const number = new Intl.NumberFormat("fa-IR");

function Figures({ title, rows }: { title: string; rows: [string, string][] }) {
  return <PanelFormCard>
    <Typography variant="h6" component="h2" sx={{ mb: 1 }}>{title}</Typography>
    <Box component="dl" sx={{ m: 0, display: "grid", gridTemplateColumns: "1fr auto", rowGap: 1, columnGap: 2 }}>
      {rows.map(([label, value]) => <Box key={label} sx={{ display: "contents" }}>
        <Typography component="dt" color="text.secondary">{label}</Typography>
        <Typography component="dd" fontWeight={700} sx={{ m: 0 }}>{value}</Typography>
      </Box>)}
    </Box>
  </PanelFormCard>;
}

const summary = (value: Summary): [string, string][] => [
  [panelMessages.adminDashboardContent.summary, number.format(value.orders)],
  ...(value.sales === null ? [] : [[panelMessages.adminDashboardContent.summary2, panelMessages.adminDashboardContent.summary3.replace("{sales}", () => String(number.format(value.sales!)))] as [string, string]]),
  [panelMessages.adminDashboardContent.summary4, number.format(value.failed_payments)],
  [panelMessages.adminDashboardContent.summary5, number.format(value.new_users)],
];

/** The work of today, late first, then the sales so far and what is still not set (F-375). */
export default function AdminDashboardContent() {
  const panelText = useTranslations("panel.adminDashboardContent");
  const [data, setData] = useState<Data>();
  const [error, setError] = useState<unknown>();
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError(undefined);
    apiClient<Data>("/v1/admin/dashboard", { requiresAuth: true, signal: controller.signal, cache: "no-store" })
      .then(setData).catch(error => { if (!controller.signal.aborted) setError(error); });
    return () => controller.abort();
  }, [retry]);

  if (!data) return <PanelSectionState error={error} retry={() => setRetry(retry + 1)} />;

  return <Stack spacing={3}>
    {data.setup.length > 0 && <Alert severity="warning">
      <Typography fontWeight={700}>{panelText("typography")}</Typography>
      <Stack direction="row" useFlexGap flexWrap="wrap" gap={1} sx={{ mt: 1 }}>
        {data.setup.map(item => <Button key={item.label} component={Link} href={item.link} variant="outlined" size="small" color="inherit">
          {item.label}
        </Button>)}
      </Stack>
    </Alert>}
    <PanelFormCard>
      <Typography variant="h6" component="h2" sx={{ mb: 1 }}>{panelText("typography2")}</Typography>
      {!data.tasks.some(task => task.count) && <Alert severity="success" sx={{ mb: 1 }}>{panelText("alert")}</Alert>}
      <Stack component="ul" sx={{ m: 0, p: 0, listStyle: "none" }}>
        {data.tasks.map(task => <Stack component="li" key={task.key} direction="row" alignItems="center" gap={1.5}
          sx={{ py: 1, borderBottom: 1, borderColor: "divider", "&:last-of-type": { borderBottom: 0 } }}>
          <Typography fontWeight={800} sx={{ minWidth: 40, textAlign: "center" }} color={task.count ? "text.primary" : "text.disabled"}>
            {number.format(task.count)}
          </Typography>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography color={task.count ? "text.primary" : "text.secondary"}>{task.label}</Typography>
            {task.overdue > 0 && <Chip size="small" color="error" label={panelText("label", { overdue: number.format(task.overdue) })} />}
          </Box>
          <Button component={Link} href={task.link} size="small" variant={task.count ? "contained" : "text"}
            aria-label={panelText("arialabel", { label: task.label })}>{panelText("button")}</Button>
        </Stack>)}
      </Stack>
    </PanelFormCard>
    <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", md: "repeat(3, minmax(0, 1fr))" } }}>
      <Figures title={panelText("title")} rows={summary(data.summary.today)} />
      <Figures title={panelText("title2")} rows={summary(data.summary.month)} />
      <Figures title={panelText("title3")} rows={[
        [panelText("rows"), number.format(data.totals.users)],
        [panelText("rows2"), number.format(data.totals.designers)],
        [panelText("rows3"), number.format(data.totals.products)],
        [panelText("rows4"), number.format(data.totals.orders)],
      ]} />
    </Box>
  </Stack>;
}
