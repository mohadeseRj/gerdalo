import { notFound } from 'next/navigation';
import PublicTaxonomyView, { makeTaxonomyMetadata } from '@/components/website/products/PublicTaxonomyView';

type Props = {
  params: Promise<{ locale: string; slug: string; type: string; taxonomySlug: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
};

async function route({ params, searchParams }: Props) {
  const { locale, slug, type, taxonomySlug } = await params;
  if (type !== 'collections' && type !== 'tags') notFound();
  return {
    locale,
    path: `/designers/${encodeURIComponent(slug)}/${type}/${encodeURIComponent(taxonomySlug)}`,
    page: (await searchParams).page,
  };
}

export async function generateMetadata(props: Props) {
  return makeTaxonomyMetadata(await route(props));
}

export default async function Page(props: Props) {
  return <PublicTaxonomyView {...await route(props)} />;
}
