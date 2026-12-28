import { Box } from "@mui/material";
import { Link } from "@/i18n/routing";
import apiClient from "@/lib/api-client";
import { productImageUrl } from "@/lib/product-format";
import { getTranslations } from "next-intl/server";
import ProductsHubGallery from "@/components/website/products/ProductsHubGallery";
import { HubDesignCard } from "@/components/website/products/ProductsHubCards";
import { featuredDesigns, type FeaturedDesignId } from "@/lib/featured-designs";

export default async function DesignsPage() {
  const t = await getTranslations("common.productsHub");
  const gallery = await apiClient<{ id: number; name: string; model: string; design_version_id: number; main_image_url: string }[]>(
    '/v1/studio-gallery', { cache: 'no-store' }).catch(() => []);
  return <ProductsHubGallery title={t("designs")}>
    <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", md: "repeat(4, minmax(0, 1fr))" } }}>
      {(Object.keys(featuredDesigns) as FeaturedDesignId[]).map(id => <HubDesignCard key={id} id={id} />)}
      {gallery.map(item => <Link key={item.id} href={'/editor/?model=' + encodeURIComponent(item.model) + '&source=' + item.design_version_id}>
        <Box component="img" src={productImageUrl(item.main_image_url, process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api')} alt={item.name} sx={{ width: '100%', borderRadius: 'var(--radius-lg)' }} />
        {item.name}
      </Link>)}
    </Box>
  </ProductsHubGallery>;
}
