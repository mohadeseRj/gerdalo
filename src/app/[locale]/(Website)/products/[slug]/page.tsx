import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getProductDetail } from '@/lib/product-detail-server';
import ProductDetailView from '@/components/website/products/ProductDetailView';
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await getProductDetail((await params).slug).catch(() => null);
  if (!product) return {};
  return { title: product.title || product.name, description: product.description?.replace(/<[^>]*>/g, '').slice(0, 160) || undefined };
}
export default async function ProductPage({ params }: Props) {
  const product = await getProductDetail((await params).slug);
  if (!product) notFound();
  return <ProductDetailView key={product.id} product={product} />;
}
