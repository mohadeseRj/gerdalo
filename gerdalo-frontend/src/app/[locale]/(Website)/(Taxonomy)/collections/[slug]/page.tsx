import PublicTaxonomyView, { makeTaxonomyMetadata } from '@/components/website/products/PublicTaxonomyView';

type Props = {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

async function route({ params, searchParams }: Props) {
  const { locale, slug } = await params;
  const query = await searchParams;
  return { locale, path: '/collections/' + encodeURIComponent(slug), page: query.page, query, section: 'collections' as const };
}

export async function generateMetadata(props: Props) {
  return makeTaxonomyMetadata(await route(props));
}

export default async function Page(props: Props) {
  return <PublicTaxonomyView {...await route(props)} />;
}
