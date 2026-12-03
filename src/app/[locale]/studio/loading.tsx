import { getTranslations } from "next-intl/server";
import { PanelFeedback } from "@/components/panel/PanelList";

export default async function Loading() {
  const t = await getTranslations("designer");
  return <PanelFeedback loading={t("loading")} />;
}
