import { Paper, Stack, Typography } from "@mui/material";
import { getTranslations } from "next-intl/server";
import DesignerAvatarForm from "@/components/designer/DesignerAvatarForm";
import DesignerPasswordForm from "@/components/designer/DesignerPasswordForm";
import DesignerProfileForm from "@/components/designer/DesignerProfileForm";
import apiClient from "@/lib/api-client";
import { requireDesigner } from "@/lib/studio-session";
import { designerEndpoint, type DesignerLanguage, type DesignerProfile } from "@/services/designerService";

export default async function Page() {
  await requireDesigner();
  const t = await getTranslations("designer");
  const { data } = await apiClient<{ data: DesignerProfile }>(designerEndpoint + "/profile", {
    requiresAuth: true, cache: "no-store",
  });
  const languages: DesignerLanguage[] = [
    { code: "fa", name: t("languages.fa"), direction: "rtl" },
    { code: "en", name: t("languages.en"), direction: "ltr" },
  ];
  return (
    <Stack spacing={2}>
      <Typography component="h1" variant="h4">{t("settings")}</Typography>
      <Paper sx={{ p: { xs: 2, sm: 3 } }}><DesignerProfileForm initial={data} languages={languages} /></Paper>
      <Paper sx={{ p: { xs: 2, sm: 3 } }}><DesignerAvatarForm initial={data.avatar} /></Paper>
      <Paper sx={{ p: { xs: 2, sm: 3 } }}><DesignerPasswordForm /></Paper>
    </Stack>
  );
}
