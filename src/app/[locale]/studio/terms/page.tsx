import DesignerTermsForm from "@/components/designer/DesignerTermsForm";
import { requireDesigner } from "@/lib/studio-session";

export default async function Page() {
  return <DesignerTermsForm initial={await requireDesigner()} />;
}
