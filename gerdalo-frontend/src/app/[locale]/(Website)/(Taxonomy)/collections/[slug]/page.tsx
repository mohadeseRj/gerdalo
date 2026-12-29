import CollectionView, { collectionMetadata } from '@/components/website/collections/CollectionView';

type Props = {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

async function route({ params, searchParams }: Props) {
  const { locale, slug } = await params;
  const decoded = (() => { try { return decodeURIComponent(slug); } catch { return slug; } })();
  return { locale, path: '/collections/' + encodeURIComponent(decoded), query: await searchParams };
}

export async function generateMetadata(props: Props) {
  return collectionMetadata(await route(props));
}

export default async function Page(props: Props) {
  return <CollectionView {...await route(props)} />;
}
