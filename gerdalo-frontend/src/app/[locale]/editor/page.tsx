import { getTranslations } from 'next-intl/server';
import Editor from '@/components/website/editor/Editor';

export async function generateMetadata() {
  const t = await getTranslations('common.editor');
  return { title: t('title'), robots: { index: false, follow: false } };
}

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { model, variant, upload, sample, art } = await searchParams;
  return <Editor initial={typeof model === 'string' ? model : ''} variantId={Number(variant)} upload={upload === '1'}
    sample={typeof sample === 'string' ? sample : undefined} art={typeof art === 'string' ? art : undefined} />;
}
