import StudioSales, { type Report } from "@/components/designer/StudioSales";
import apiClient from "@/lib/api-client";
import { requireDesigner } from "@/lib/studio-session";
import { designerEndpoint } from "@/services/designerService";

export default async function Page() {
  await requireDesigner();
  const { data } = await apiClient<{ data: Report }>(designerEndpoint + "/sales", { requiresAuth: true, cache: "no-store" });
  return <StudioSales initial={data} />;
}
