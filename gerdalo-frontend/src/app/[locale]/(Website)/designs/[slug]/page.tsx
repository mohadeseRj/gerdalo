import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import DesignView from '@/components/website/products/DesignView';
import { getDesignPage } from '@/lib/product-detail-server';
import { getCanonicalPathname } from '@/lib/canonical-path';

type Props = {
  params: Promise<{ slug: string; locale: string }>;
  searchParams: Promise<{ products?: string; from?: string; category?: string }>;
};

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug, locale } = await params;
  const design = await getDesignPage(slug, locale, await searchParams).catch(() => null);
  if (!design) return {};
  const path = (code: string) => getCanonicalPathname(code, ['designs', encodeURIComponent(design.slug)]);
  return {
    title: design.name,
    description: design.available ? design.description?.slice(0, 160) || undefined : undefined,
    // Every choice of products shares one indexed address; a closed design leaves the index.
    alternates: { canonical: path(locale), languages: { fa: path('fa'), en: path('en') } },
    robots: { index: design.available, follow: true },
  };
}

export default async function DesignDetailPage({ params, searchParams }: Props) {
  const { slug, locale } = await params;
  const query = await searchParams;
  const design = await getDesignPage(slug, locale, query);
  if (!design) notFound();
  return <DesignView key={design.slug} design={design} choices={query.products} from={query.from} />;
}
