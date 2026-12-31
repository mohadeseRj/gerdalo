import { Stack } from "@mui/material";
import { getTranslations } from "next-intl/server";
import StudioDashboard, { StudioLinks } from "@/components/designer/StudioDashboard";
import type { Report } from "@/components/designer/StudioSales";
import { requireDesigner, studioAccess } from "@/lib/studio-session";
import apiClient from "@/lib/api-client";
import { designerEndpoint, getDesignerProfile } from "@/services/designerService";

export async function generateMetadata() {
  const t = await getTranslations("studio");
  return { title: t("dashboard") };
}

export default async function Page() {
  if (await studioAccess() !== "full") return <StudioLinks buyer />;
  const terms = await requireDesigner();
  const [{ data }, profile] = await Promise.all([
    apiClient<{ data: Report }>(designerEndpoint + "/sales", { requiresAuth: true, cache: "no-store" }),
    getDesignerProfile(),
  ]);
  return <Stack gap={2}><StudioLinks buyer={false} /><StudioDashboard data={data} slug={profile.published_slug} accepted={terms.accepted} /></Stack>;
}
