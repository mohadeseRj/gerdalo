import { getTranslations } from "next-intl/server";
import DesignerTermsForm from "@/components/designer/terms/DesignerTermsForm";
import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import { requireDesigner } from "@/lib/studio-session";

export default async function Page() {
  const [terms, t] = await Promise.all([requireDesigner(), getTranslations("designer")]);
  return <>
    <PanelBreadcrumb title={t("terms")} heading="h1"
      items={[{ href: "/studio/", label: t("dashboard"), home: true }, { label: t("terms") }]} />
    <DesignerTermsForm initial={terms} />
  </>;
}
