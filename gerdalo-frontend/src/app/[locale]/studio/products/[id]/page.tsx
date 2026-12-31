import StudioDenied from "@/components/designer/StudioDenied";
import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import { PanelFormCard } from "@/components/panel/PanelForm";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import DesignerProductForm from "@/components/designer/products/DesignerProductForm";
import { ApiError } from "@/lib/api-client";
import { studioAccess } from "@/lib/studio-session";
import { getDesignerProduct } from "@/services/designerWorkflowService";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  if (await studioAccess() !== "full") return <StudioDenied />;
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const product = await getDesignerProduct(id)
    .catch(error => {
      if (error instanceof ApiError && error.status === 404) notFound();
      throw error;
    });
  const t = await getTranslations("designer");
  const title = product.data.name || t("editProduct");
  return <>
    <PanelBreadcrumb title={title} heading="h1" items={[
      { href: "/studio/", label: t("dashboard"), home: true },
      { href: "/studio/products/", label: t("designerProducts") },
      { label: title },
    ]} />
    <PanelFormCard><DesignerProductForm initial={product.data} /></PanelFormCard>
  </>;
}
