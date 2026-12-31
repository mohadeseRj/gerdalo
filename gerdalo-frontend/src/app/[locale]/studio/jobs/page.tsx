import StudioDenied from "@/components/designer/StudioDenied";
import { studioAccess } from "@/lib/studio-session";
import JobList from '@/components/designer/jobs/JobList';

export default async function Page() {
  if (await studioAccess() !== "full") return <StudioDenied />;
  return <JobList />;
}
