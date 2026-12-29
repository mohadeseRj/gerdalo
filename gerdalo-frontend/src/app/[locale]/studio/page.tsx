import StudioDashboard from "@/components/designer/StudioDashboard";
import type { Report } from "@/components/designer/StudioSales";
import { requireDesigner } from "@/lib/studio-session";
import apiClient from "@/lib/api-client";
import { designerEndpoint, getDesignerProfile } from "@/services/designerService";

export default async function Page() {
  const terms = await requireDesigner();
  const [{ data }, profile] = await Promise.all([
    apiClient<{ data: Report }>(designerEndpoint + "/sales", { requiresAuth: true, cache: "no-store" }),
    getDesignerProfile(),
  ]);
  return <StudioDashboard data={data} slug={profile.published_slug} accepted={terms.accepted} />;
}
