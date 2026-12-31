import StudioDenied from "@/components/designer/StudioDenied";
import DesignerProducts from "@/components/designer/products/DesignerProducts";
import { studioAccess } from "@/lib/studio-session";

export default async function Page() {
  if (await studioAccess() !== "full") return <StudioDenied />;
  return <DesignerProducts />;
}
