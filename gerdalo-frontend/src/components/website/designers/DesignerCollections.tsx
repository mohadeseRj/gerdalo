import { Box, Card, Typography } from "@mui/material";
import { getTranslations } from "next-intl/server";
import { productGrid } from "@/components/website/products/product-grid";
import { productImageUrl } from "@/lib/product-format";
import type { PublicDesigner } from "@/services/designerDirectoryService";
import CardLink from "./CardLink";

const api = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api";

export default async function DesignerCollections({ collections }: { collections: PublicDesigner["collections"] }) {
  const t = await getTranslations("common.publicDesigner");
  return (
    <Box component="ul" sx={{ ...productGrid, listStyle: "none", p: 0, m: 0 }}>
      {collections.map(collection => {
        const image = productImageUrl(collection.image_url, api);
        return <Card component="li" key={collection.path} variant="outlined" sx={{ borderRadius: "var(--radius-lg)", minWidth: 0, bgcolor: "var(--paper-0)" }}>
          <CardLink href={collection.path}>
            <Box sx={{ aspectRatio: "4 / 3", bgcolor: "var(--paper-100)" }}>
              {image && <Box component="img" src={image} alt="" loading="lazy"
                sx={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />}
            </Box>
            <Box sx={{ p: 1.5, overflowWrap: "anywhere" }}>
              <Typography component="h2" fontWeight={800}>{collection.name}</Typography>
              <Typography variant="body2" color="text.secondary">{t("collectionProducts", { count: collection.products_count })}</Typography>
            </Box>
          </CardLink>
        </Card>;
      })}
    </Box>
  );
}
