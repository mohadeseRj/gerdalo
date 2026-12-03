"use client";

import { useTranslations } from "next-intl";
import { PanelFeedback } from "@/components/panel/PanelList";

export default function StudioError({ reset }: { reset: () => void }) {
  const t = useTranslations("designer");
  return <PanelFeedback error={t("error")} retry={{ label: t("retry"), run: reset }} />;
}
