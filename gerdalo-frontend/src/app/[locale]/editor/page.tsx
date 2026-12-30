import { getTranslations } from 'next-intl/server';
import Editor from '@/components/website/editor/Editor';
import { WishlistProvider } from '@/contexts/WishlistContext';

export async function generateMetadata() {
  const t = await getTranslations('common.editor');
  return { title: t('title'), robots: { index: false, follow: false } };
}

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { model, variant, upload, sample, art, project, resume, source, area, file, from, design, products, line, swap, order, panel } = await searchParams;
  // The design gallery inside the editor uses the shopper's favorites.
  return <WishlistProvider><Editor initial={typeof model === 'string' ? model : ''} models={Array.isArray(model) ? model : undefined}
    variantId={Number(variant)} upload={upload === '1'} gallery={panel === 'gallery'} source={Number(source) || undefined}
    project={typeof project === 'string' ? project : undefined} resume={resume === '1'}
    sample={typeof sample === 'string' ? sample : undefined} art={typeof art === 'string' ? art : undefined}
    area={Number(area) || 0} file={file === '1'} fromProduct={from === 'product'}
    design={typeof design === 'string' ? design : undefined} products={typeof products === 'string' ? products : undefined}
    line={typeof line === 'string' ? line : undefined} swap={swap === '1'}
    order={Number(order) || undefined} /></WishlistProvider>;
}
