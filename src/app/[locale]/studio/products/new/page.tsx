import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import { PanelFormCard } from "@/components/panel/PanelForm";
import { getTranslations } from "next-intl/server";
import DesignerProductForm from "@/components/designer/products/DesignerProductForm";
import { requireDesigner } from "@/lib/studio-session";

export default async function Page() {
  await requireDesigner();
  const t = await getTranslations("designer");
  const title = t("newProduct");
  return <>
    <PanelBreadcrumb title={title} heading="h1" items={[
      { href: "/studio/", label: t("dashboard"), home: true },
      { href: "/studio/products/", label: t("designerProducts") },
      { label: title },
    ]} />
    <PanelFormCard><DesignerProductForm /></PanelFormCard>
  </>;
}
