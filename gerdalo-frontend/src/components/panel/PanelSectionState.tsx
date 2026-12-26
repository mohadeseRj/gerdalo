"use client";

import { SectionError, SectionLoading } from "@/components/common/SectionFeedback";
import { ApiError } from "@/lib/api-client";

export function PanelSectionState({ error, retry }: { error: unknown; retry: () => void }) {
  if (!error) return <SectionLoading />;
  const status = error instanceof ApiError ? error.status : undefined;
  return <SectionError retry={status === 403 ? undefined : retry} retryLabel="تلاش دوباره" message={
    status === 0 ? "اتصال اینترنت قطع شده است." : status === 403 ? "دسترسی ندارید." : "بارگذاری این بخش انجام نشد."
  } />;
}
