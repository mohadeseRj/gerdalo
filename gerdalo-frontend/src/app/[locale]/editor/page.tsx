import { getTranslations } from 'next-intl/server';
import Editor from '@/components/website/editor/Editor';

export async function generateMetadata() {
  const t = await getTranslations('common.editor');
  return { title: t('title'), robots: { index: false, follow: false } };
}

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { model, variant, upload, sample, art, project, resume, source, area, file, from } = await searchParams;
  return <Editor initial={typeof model === 'string' ? model : ''} models={Array.isArray(model) ? model : undefined}
    variantId={Number(variant)} upload={upload === '1'} source={Number(source) || undefined}
    project={typeof project === 'string' ? project : undefined} resume={resume === '1'}
    sample={typeof sample === 'string' ? sample : undefined} art={typeof art === 'string' ? art : undefined}
    area={Number(area) || 0} file={file === '1'} fromProduct={from === 'product'} />;
}
