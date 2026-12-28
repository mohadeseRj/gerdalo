import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getProductDetail } from '@/lib/product-detail-server';
import ProductDetailView from '@/components/website/products/ProductDetailView';
type Props = { params: Promise<{ slug: string; locale: string }>; searchParams: Promise<{ deal?: string; variant?: string }> };
export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug, locale } = await params;
  const product = await getProductDetail(slug, locale, (await searchParams).deal === '1', (await searchParams).variant).catch(() => null);
  if (!product) return {};
  return {
    other: { 'catalog-product-id': String(product.id), 'catalog-product-locales': product.available_locales.join(',') },
    title: product.seo?.seo_title || product.title || product.name,
    description: product.seo?.seo_description || product.description?.replace(/<[^>]*>/g, '').slice(0, 160) || undefined,
  };
}
export default async function ProductPage({ params, searchParams }: Props) {
  const { slug, locale } = await params;
  const product = await getProductDetail(slug, locale, (await searchParams).deal === '1', (await searchParams).variant);
  if (!product) notFound();
  return <ProductDetailView key={product.id + ':' + product.variant_id} product={product} />;
}
