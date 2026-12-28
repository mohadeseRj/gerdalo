"use client";

import CategoryOutlined from "@mui/icons-material/CategoryOutlined";
import { Box, Card, CardActionArea, Typography } from "@mui/material";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { featuredDesigns, type FeaturedDesignId } from "@/lib/featured-designs";
import { categoryProductsPath } from "@/lib/products-hub";
import { productImageUrl } from "@/lib/product-format";
import type { Category } from "@/services/productService";

const rawProductImages = {
  shirt: "White crew-neck T-shirt on transparent background.webp",
  sweatshirt: "White Crewneck Sweatshirt Mockup.webp",
  mug: "Glossy White Ceramic Coffee Mug.webp",
  bag: "White Canvas Tote Bag Mockup.webp",
  case: "Minimalist White Smartphone Case Mockup.webp",
  sticker: "Symmetrical Monarch Butterfly Sticker.webp",
};

const categoriesByImage: Record<keyof typeof rawProductImages, string[]> = {
  shirt: ["tshirt", "tshirts", "shirt", "shirts", "tee", "تی‌شرت", "تیشرت", "تی-شرت"],
  sweatshirt: ["sweatshirt", "sweatshirts", "سویشرت", "سوئیشرت"],
  mug: ["mug", "mugs", "ماگ", "لیوان"],
  bag: ["bag", "bags", "tote", "tote-bag", "کیف", "ساک-پارچه‌ای"],
  case: ["phone-case", "phone-cases", "قاب-گوشی", "قاب-موبایل"],
  sticker: ["sticker", "stickers", "استیکر", "برچسب"],
};

export function categoryImage(category: Category) {
  if (category.image_path) return productImageUrl('/storage/' + category.image_path, process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api');
  const names = [category.slug, category.name].map(value =>
    value.toLowerCase().replace(/^(en-|demo-)+/, "").replace(/\s*\((?:demo|دمو)\)$/, "").trim());
  for (const [image, aliases] of Object.entries(categoriesByImage)) {
    if (names.some(name => aliases.includes(name))) {
      return `/images/homepage/${rawProductImages[image as keyof typeof rawProductImages]}`;
    }
  }
}

const cardStyle = { height: "100%", borderRadius: "var(--radius-md)", borderColor: "var(--line)" };
const mediaStyle = { position: "relative", display: "grid", placeItems: "center", bgcolor: "var(--paper-100)" };

export function HubCategoryCard({ category }: { category: Category }) {
  const t = useTranslations('common.products');
  const image = categoryImage(category);
  return (
    <Card variant="outlined" sx={cardStyle}>
      <CardActionArea component={Link} href={categoryProductsPath(category.slug)} prefetch={false} sx={{ height: "100%" }}>
        <Box sx={{ ...mediaStyle, aspectRatio: "4 / 3", color: "text.secondary" }}>
          {image ? (
            <Image src={image} alt="" fill sizes="176px" style={{ objectFit: "contain", padding: "8%" }} />
          ) : <CategoryOutlined aria-hidden sx={{ fontSize: 36 }} />}
        </Box>
        <Typography component="h3" sx={{ px: 1, py: 1.25, textAlign: "center", fontSize: "0.95rem", fontWeight: 800, overflowWrap: "anywhere" }}>
          {category.name}
          <Typography component="span" display="block" variant="caption">{t('models', { count: category.raw_count ?? 0 })}</Typography>
        </Typography>
      </CardActionArea>
    </Card>
  );
}

export function HubDesignCard({ id }: { id: FeaturedDesignId }) {
  const t = useTranslations("common.website.home.popularDesigns");
  return (
    <Card component="article" id={`design-${id}`} variant="outlined" sx={cardStyle}>
      <Box sx={{ ...mediaStyle, aspectRatio: "1 / 1" }}>
        <Image src={featuredDesigns[id]} alt={t(`items.${id}.imageAlt`)} fill sizes="240px" style={{ objectFit: "cover" }} />
      </Box>
      <Box sx={{ px: 1.25, py: 1 }}>
        <Typography component="h3" fontWeight={800}>{t(`items.${id}.title`)}</Typography>
        <Typography variant="body2" color="text.secondary">
          {t("artistCredit", { name: t(`items.${id}.artist`) })}
        </Typography>
      </Box>
    </Card>
  );
}
