import { Paper, Stack, Typography } from "@mui/material";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import DesignerProductForm from "@/components/designer/DesignerProductForm";
import apiClient, { ApiError } from "@/lib/api-client";
import { requireDesigner } from "@/lib/studio-session";
import { productsEndpoint, type ProductDetail } from "@/services/designerWorkflowService";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireDesigner();
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const product = await apiClient<{ data: ProductDetail }>(`${productsEndpoint}/${id}`, { requiresAuth: true, cache: "no-store" })
    .catch(error => {
      if (error instanceof ApiError && error.status === 404) notFound();
      throw error;
    });
  const t = await getTranslations("designer");
  return <Paper sx={{ p: { xs: 2, sm: 3 } }}><Stack spacing={2}>
    <Typography component="h1" variant="h4">{product.data.name || t("editProduct")}</Typography>
    <DesignerProductForm initial={product.data} />
  </Stack></Paper>;
}
