import StudioDenied from "@/components/designer/StudioDenied";
import { studioAccess } from "@/lib/studio-session";
import EarningsPage from '@/components/designer/earnings/EarningsPage';

export default async function Page() {
  if (await studioAccess() === "buyer") return <StudioDenied />;
  return <EarningsPage />;
}
