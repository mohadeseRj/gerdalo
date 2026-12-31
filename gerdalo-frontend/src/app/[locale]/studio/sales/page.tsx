import StudioDenied from "@/components/designer/StudioDenied";
import StudioSales, { type Report } from "@/components/designer/StudioSales";
import apiClient from "@/lib/api-client";
import { studioAccess } from "@/lib/studio-session";
import { designerEndpoint } from "@/services/designerService";

export default async function Page() {
  if (await studioAccess() !== "full") return <StudioDenied />;
  const { data } = await apiClient<{ data: Report }>(designerEndpoint + "/sales", { requiresAuth: true, cache: "no-store" });
  return <StudioSales initial={data} />;
}
