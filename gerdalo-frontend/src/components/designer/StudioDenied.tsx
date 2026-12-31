import { Alert } from "@mui/material";
import { getTranslations } from "next-intl/server";

export default async function StudioDenied() {
  const t = await getTranslations("studio");
  return <Alert severity="warning">{t("accessDenied")}</Alert>;
}
