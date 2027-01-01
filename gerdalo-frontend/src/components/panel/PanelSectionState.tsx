"use client";

import { SectionError, SectionLoading } from "@/components/common/SectionFeedback";
import { ApiError } from "@/lib/api-client";
import { useTranslations } from "next-intl";

export function PanelSectionState({ error, retry }: { error: unknown; retry: () => void }) {
  const panelText = useTranslations("panel.panelSectionState");
  if (!error) return <SectionLoading />;
  const status = error instanceof ApiError ? error.status : undefined;
  return <SectionError retry={status === 403 ? undefined : retry} retryLabel={panelText("retry")} message={
    status === 0 ? panelText("offline") : status === 403 ? panelText("forbidden") : panelText("loadFailed")
  } />;
}
