"use client";

import { Alert, Button, Stack, Typography } from "@mui/material";
import { useFormatter, useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { PanelFormCard } from "@/components/panel/PanelForm";
import type { Report } from "./StudioSales";

export function StudioLinks({ buyer }: { buyer: boolean }) {
  const t = useTranslations("studio");
  return <Stack gap={2}>
    {buyer && <>
      <Typography component="h1" variant="h5">{t("dashboard")}</Typography>
      <Button component={Link} href="/studio/become-designer/" variant="contained" sx={{ alignSelf: "start" }}>
        {t("becomeDesigner")}
      </Button>
    </>}
    <Stack direction="row" gap={1} flexWrap="wrap">
      <Button component={Link} href="/editor/">{t("openEditor")}</Button>
      <Button component={Link} href="/cart/">{t("cart")}</Button>
    </Stack>
  </Stack>;
}

export default function StudioDashboard({ data, slug, accepted }: {
  data: Report; slug?: string | null; accepted: boolean;
}) {
  const t = useTranslations("studio");
  const designer = useTranslations("designer");
  const fmt = useFormatter();
  const { states, month, debt, available, jobs, payout, top } = data.dashboard;
  const fresh = !Object.keys(states).length && !month.units && !top.length;
  const currency = (amount: number) => fmt.number(amount) + " " + t("toman");
  return <Stack spacing={2}>
    <Typography component="h1" variant="h5">{t("dashboard")}</Typography>
    {slug && <Button component={Link} href={"/designers/" + encodeURIComponent(slug) + "/"}>{designer("viewMyPage")}</Button>}
    {!accepted && <Alert severity="info" action={<Button component={Link} href="/studio/terms/">{t("terms")}</Button>}>{designer("notAccepted")}</Alert>}
    {!!(states.rejected || jobs.length || payout) && <PanelFormCard>
      <Typography variant="h6">{t("waitingForYou")}</Typography>
      {!!states.rejected && <Button component={Link} href="/studio/designs/selling/?status=rejected">{t("rejected")} · {fmt.number(states.rejected)}</Button>}
      {jobs.map(id => <Button key={id} component={Link} href={"/studio/jobs/" + id + "/"}>{t("jobAction")} · {fmt.number(id)}</Button>)}
      {payout && <Button component={Link} href="/studio/earnings/">{t("rejectedPayout")}</Button>}
    </PanelFormCard>}
    {fresh ? <PanelFormCard>
      <Button component={Link} href="/studio/learn/">{t("tutorials")}</Button>
      <Button component={Link} href="/studio/designs/selling/new/">{t("firstDesign")}</Button>
      <Button component={Link} href="/studio/settings/">{t("complete")}</Button>
    </PanelFormCard> : <>
      <PanelFormCard>
        <Typography variant="h6">{t("month")}</Typography>
        <Typography>{t("units")} · {fmt.number(month.units)}</Typography>
        <Typography>{t("income")} · {currency(month.income)}</Typography>
        <Typography>{t("debt")} · {currency(debt)}</Typography>
        <Typography>{t("available")} · {currency(available)}</Typography>
      </PanelFormCard>
      <PanelFormCard>
        <Typography variant="h6">{t("designs")}</Typography>
        {["draft", "pending_review", "approved", "published", "rejected"].map(key =>
          <Button key={key} component={Link} href={"/studio/designs/selling/?status=" + key}>{t(key)} · {fmt.number(states[key] ?? 0)}</Button>)}
      </PanelFormCard>
      {!!top.length && <PanelFormCard>
        <Typography variant="h6">{t("top")}</Typography>
        {top.map((row, i) => <Typography key={i}>{row.name} · {fmt.number(row.units)}</Typography>)}
      </PanelFormCard>}
    </>}
  </Stack>;
}
