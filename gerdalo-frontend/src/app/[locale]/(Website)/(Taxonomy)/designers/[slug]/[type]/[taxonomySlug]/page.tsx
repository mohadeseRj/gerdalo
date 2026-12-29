import { notFound, permanentRedirect } from 'next/navigation';
import { getCanonicalPathname } from '@/lib/canonical-path';
import { getPublicTaxonomy } from '@/lib/catalog-taxonomy-server';
import { getPublicDesigner } from '@/services/designerDirectoryService';
import CollectionView, { collectionMetadata } from '@/components/website/collections/CollectionView';
import PublicTaxonomyView, { makeTaxonomyMetadata } from '@/components/website/products/PublicTaxonomyView';

type Props = {
  params: Promise<{ locale: string; slug: string; type: string; taxonomySlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const decode = (value: string) => { try { return decodeURIComponent(value); } catch { return value; } };

async function route({ params, searchParams }: Props) {
  const { locale, slug, type, taxonomySlug } = await params;
  if (type !== 'collections' && type !== 'tags') notFound();
  const query = await searchParams;
  return {
    locale,
    type,
    path: `/designers/${encodeURIComponent(decode(slug))}/${type}/${encodeURIComponent(decode(taxonomySlug))}`,
    page: query.page,
    query,
    section: 'designer_tags' as const,
  };
}

/** A renamed designer keeps old links working, and a tag opens their page filtered by it (F-441, F-442). */
async function forward({ params }: Props) {
  const { locale, slug, type, taxonomySlug } = await params;
  const designer = await getPublicDesigner(locale, decode(slug)).catch(() => null);
  if (!designer) return;
  const current = 'redirect' in designer ? designer.redirect : designer.profile.slug;
  const owner = getCanonicalPathname(locale, ['designers', encodeURIComponent(current)]);
  if (type === 'tags') {
    const tag = await getPublicTaxonomy(locale, `/designers/${encodeURIComponent(current)}/tags/${encodeURIComponent(decode(taxonomySlug))}`)
      .catch(() => null);
    permanentRedirect(tag ? `${owner}?tag=${encodeURIComponent(tag.name)}` : owner);
  }
  if ('redirect' in designer) permanentRedirect(`${owner}collections/${encodeURIComponent(decode(taxonomySlug))}/`);
}

export async function generateMetadata(props: Props) {
  const view = await route(props);
  return view.type === 'collections' ? collectionMetadata(view) : makeTaxonomyMetadata(view);
}

export default async function Page(props: Props) {
  const view = await route(props);
  await forward(props);
  return view.type === 'collections' ? <CollectionView {...view} /> : <PublicTaxonomyView {...view} />;
}
