import { Alert, Box, Button, Paper, Stack, Typography } from "@mui/material";
import { getTranslations } from "next-intl/server";
import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import { requireDesigner } from "@/lib/studio-session";
import { dashboardCounts, getDesignerDashboard, getDesignerProfile } from "@/services/designerService";

export default async function Page() {
  const terms = await requireDesigner();
  const t = await getTranslations("designer");
  const [data, profile] = await Promise.all([getDesignerDashboard(), getDesignerProfile().catch(() => null)]);
  const slug = profile?.translations.fa?.status === "published" ? profile.translations.fa.slug : null;
  const number = new Intl.NumberFormat("fa");
  return (
    <Stack spacing={3}>
      <PanelBreadcrumb title={t("dashboard")} heading="h1" />
      {slug && <Button href={`/designers/${encodeURIComponent(slug)}/`} variant="outlined" sx={{ alignSelf: "flex-start" }}>{t("viewMyPage")}</Button>}
      {!terms.accepted && <Alert severity="info" action={<Button href="/studio/terms/">{t("terms")}</Button>}>{t("notAccepted")}</Alert>}
      <Box component="dl" sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(2, 1fr)", sm: "repeat(3, 1fr)" }, gap: 2, m: 0 }}>
        {dashboardCounts.map(count => (
          <Paper key={count} variant="outlined" sx={{ p: 2 }}>
            <Typography component="dt" color="text.secondary">{t(`counts.${count}`)}</Typography>
            <Typography component="dd" variant="h5" sx={{ m: 0 }}>{number.format(data[count])}</Typography>
          </Paper>
        ))}
      </Box>
    </Stack>
  );
}
