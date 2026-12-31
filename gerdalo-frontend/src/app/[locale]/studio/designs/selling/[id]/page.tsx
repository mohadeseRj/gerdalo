import StudioDenied from "@/components/designer/StudioDenied";
import { studioAccess } from "@/lib/studio-session";
import WorkForm from '@/components/designer/works/WorkForm';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  if (await studioAccess() !== "full") return <StudioDenied />;
  return <WorkForm id={Number((await params).id)} />;
}
