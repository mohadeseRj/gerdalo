import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getProductDetail, getProductExtras, getProductPageContent } from '@/lib/product-detail-server';
import ProductDetailView from '@/components/website/products/ProductDetailView';
import { getCanonicalPathname, getSiteOrigin } from '@/lib/canonical-path';
import { productImageUrl } from '@/lib/product-format';
type Props = {
  params: Promise<{ slug: string; locale: string }>;
  searchParams: Promise<{ deal?: string; variant?: string; color?: string; size?: string; model?: string }>;
};
export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug, locale } = await params;
  const product = await getProductDetail(slug, locale, (await searchParams).deal === '1', (await searchParams).variant).catch(() => null);
  if (!product) return {};
  const extras = await getProductExtras(product.id, locale).catch(() => null);
  const path = (code: string, name: string) => getCanonicalPathname(code, ['products', encodeURIComponent(name)]);
  return {
    other: { 'catalog-product-id': String(product.id), 'catalog-product-locales': product.available_locales.join(',') },
    title: product.seo?.seo_title || product.title || product.name,
    description: product.seo?.seo_description || product.description?.replace(/<[^>]*>/g, '').slice(0, 160) || undefined,
    // Every color and size shares one indexed address.
    alternates: {
      canonical: path(locale, product.slug),
      languages: Object.fromEntries(Object.entries(extras?.slugs ?? {}).map(([code, name]) => [code, path(code, name)])),
    },
  };
}
export default async function ProductPage({ params, searchParams }: Props) {
  const { slug, locale } = await params;
  const query = await searchParams;
  const product = await getProductDetail(slug, locale, query.deal === '1', query.variant);
  if (!product) notFound();
  const [extras, content] = await Promise.all([getProductExtras(product.id, locale), getProductPageContent(locale)]);
  const url = getSiteOrigin() + getCanonicalPathname(locale, ['products', encodeURIComponent(product.slug)]);
  const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';
  const prices = product.variants.filter(variant => variant.is_active).map(variant => variant.unit_price);
  const schema = {
    '@context': 'https://schema.org', '@type': 'Product',
    name: product.title || product.name, url,
    image: product.images.map(image => productImageUrl(image.url, api)).filter(Boolean),
    description: extras.intro.join(' ').replace(/<[^>]*>/g, '').slice(0, 500) || undefined,
    // Prices are stored in toman; schema.org only knows the rial code.
    offers: prices.length ? {
      '@type': 'AggregateOffer', priceCurrency: 'IRR', url,
      lowPrice: Math.min(...prices) * 10, highPrice: Math.max(...prices) * 10, offerCount: prices.length,
      availability: `https://schema.org/${product.is_purchasable ? 'InStock' : 'OutOfStock'}`,
    } : undefined,
  };
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, '\\u003c') }} />
    <ProductDetailView key={product.id + ':' + product.variant_id} product={product} extras={extras} content={content}
      choice={{ color: query.color, size: query.size, model: query.model }} />
  </>;
}
