import StudioDenied from "@/components/designer/StudioDenied";
import { studioAccess } from "@/lib/studio-session";
import WorkForm from '@/components/designer/works/WorkForm';
export default async function Page() {
  if (await studioAccess() !== "full") return <StudioDenied />;
  return <WorkForm />;
}
