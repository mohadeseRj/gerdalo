import DesignerProducts from "@/components/designer/DesignerProducts";
import { requireDesigner } from "@/lib/studio-session";

export default async function Page() {
  await requireDesigner();
  return <DesignerProducts />;
}
