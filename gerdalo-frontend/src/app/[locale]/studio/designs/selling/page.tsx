import { getTranslations } from "next-intl/server";
import StudioDenied from "@/components/designer/StudioDenied";
import { studioAccess } from "@/lib/studio-session";
import WorkList from '@/components/designer/works/WorkList';
export async function generateMetadata() {
  const t = await getTranslations("studio");
  return { title: t("designs") };
}

export default async function Page() {
  if (await studioAccess() !== "full") return <StudioDenied />;
  return <WorkList />;
}
