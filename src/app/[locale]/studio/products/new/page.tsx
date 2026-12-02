import { Paper, Stack, Typography } from "@mui/material";
import { getTranslations } from "next-intl/server";
import DesignerProductForm from "@/components/designer/DesignerProductForm";
import { requireDesigner } from "@/lib/studio-session";

export default async function Page() {
  await requireDesigner();
  const t = await getTranslations("designer");
  return <Paper sx={{ p: { xs: 2, sm: 3 } }}><Stack spacing={2}>
    <Typography component="h1" variant="h4">{t("newProduct")}</Typography>
    <DesignerProductForm />
  </Stack></Paper>;
}
