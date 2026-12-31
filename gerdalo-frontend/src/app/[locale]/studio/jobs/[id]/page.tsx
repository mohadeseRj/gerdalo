import StudioDenied from "@/components/designer/StudioDenied";
import { studioAccess } from "@/lib/studio-session";
import { notFound } from 'next/navigation';
import JobDetail from '@/components/designer/jobs/JobDetail';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  if (await studioAccess() !== "full") return <StudioDenied />;
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  return <JobDetail id={id} />;
}
