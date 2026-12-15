import { notFound } from 'next/navigation';
import PublicTaxonomyView, { makeTaxonomyMetadata } from '@/components/website/products/PublicTaxonomyView';

type Props = {
  params: Promise<{ locale: string; slug: string; type: string; taxonomySlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

async function route({ params, searchParams }: Props) {
  const { locale, slug, type, taxonomySlug } = await params;
  if (type !== 'collections' && type !== 'tags') notFound();
  const query = await searchParams;
  return {
    locale,
    path: `/designers/${encodeURIComponent(slug)}/${type}/${encodeURIComponent(taxonomySlug)}`,
    page: query.page,
    query,
    section: type === 'collections' ? 'designer_collections' as const : 'designer_tags' as const,
  };
}

export async function generateMetadata(props: Props) {
  return makeTaxonomyMetadata(await route(props));
}

export default async function Page(props: Props) {
  return <PublicTaxonomyView {...await route(props)} />;
}
