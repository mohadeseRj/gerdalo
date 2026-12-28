import { cache } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import RawProductView from '@/components/website/products/RawProductView';
import type { PublicRawItem } from '@/services/rawCatalogService';

type Props = { searchParams: Promise<{ variant?: string }>; params: Promise<{ locale: string; slug: string }> };
const fetchRawProduct = cache(async (slug: string, locale: string): Promise<PublicRawItem | null> => {
  let canonicalSlug: string;
  try { canonicalSlug = decodeURIComponent(slug); }
  catch { return null; }
  const api = process.env.PRODUCT_API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';
  const response = await fetch(api.replace(/\/$/, '') + '/v1/raw-products/' + encodeURIComponent(canonicalSlug) + '?' + new URLSearchParams({ locale }), {
    cache: 'no-store', signal: AbortSignal.timeout(15000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Raw product could not be loaded.');
  return response.json();
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const item = await fetchRawProduct(slug, locale).catch(() => null);
  return item ? { title: item.seo_title || item.name, description: item.seo_description || item.description.slice(0, 160) } : {};
}

export default async function Page({ params, searchParams }: Props) {
  const { locale, slug } = await params;
  const item = await fetchRawProduct(slug, locale);
  if (!item) notFound();
  return <RawProductView initial={Number((await searchParams).variant) || 0} key={slug} item={item} locale={locale} />;
}
