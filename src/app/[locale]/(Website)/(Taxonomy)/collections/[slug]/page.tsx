import PublicTaxonomyView, { makeTaxonomyMetadata } from '@/components/website/products/PublicTaxonomyView';

type Props = {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
};

async function route({ params, searchParams }: Props) {
  const { locale, slug } = await params;
  return { locale, path: '/collections/' + encodeURIComponent(slug), page: (await searchParams).page };
}

export async function generateMetadata(props: Props) {
  return makeTaxonomyMetadata(await route(props));
}

export default async function Page(props: Props) {
  return <PublicTaxonomyView {...await route(props)} />;
}
