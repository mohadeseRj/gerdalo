import { Alert, Box, Button, Paper, Stack, Typography } from "@mui/material";
import { getTranslations } from "next-intl/server";
import apiClient from "@/lib/api-client";
import { requireDesigner } from "@/lib/studio-session";
import { dashboardCounts, designerEndpoint, type DesignerDashboard } from "@/services/designerService";

export default async function Page() {
  const terms = await requireDesigner();
  const t = await getTranslations("designer");
  const { data } = await apiClient<{ data: DesignerDashboard }>(designerEndpoint + "/dashboard", {
    requiresAuth: true, cache: "no-store",
  });
  const number = new Intl.NumberFormat("fa");
  return (
    <Stack spacing={3}>
      <Typography component="h1" variant="h4">{t("dashboard")}</Typography>
      {!terms.accepted && <Alert severity="info" action={<Button href="/studio/terms/">{t("terms")}</Button>}>{t("notAccepted")}</Alert>}
      <Box component="dl" sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(2, 1fr)", sm: "repeat(3, 1fr)" }, gap: 2, m: 0 }}>
        {dashboardCounts.map(count => (
          <Paper key={count} sx={{ p: 2, border: "1px solid var(--line)" }}>
            <Typography component="dt" color="text.secondary">{t(`counts.${count}`)}</Typography>
            <Typography component="dd" variant="h5" sx={{ m: 0 }}>{number.format(data[count])}</Typography>
          </Paper>
        ))}
      </Box>
    </Stack>
  );
}
