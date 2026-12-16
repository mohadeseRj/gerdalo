import { Box } from "@mui/material";
import { getTranslations } from "next-intl/server";
import ProductsHubGallery from "@/components/website/products/ProductsHubGallery";
import { HubDesignCard } from "@/components/website/products/ProductsHubCards";
import { featuredDesigns, type FeaturedDesignId } from "@/lib/featured-designs";

export default async function DesignsPage() {
  const t = await getTranslations("common.productsHub");
  return <ProductsHubGallery title={t("designs")}>
    <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", md: "repeat(4, minmax(0, 1fr))" } }}>
      {(Object.keys(featuredDesigns) as FeaturedDesignId[]).map(id => <HubDesignCard key={id} id={id} />)}
    </Box>
  </ProductsHubGallery>;
}
