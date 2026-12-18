import { notFound } from 'next/navigation';
import CatalogDesignReview from '@/components/website-dashboard/catalog/designs/CatalogDesignReview';

export const metadata = { title: 'بررسی طرح' };

export default async function Page({ params }: { params: Promise<{ design: string; version: string }> }) {
  const { design, version } = await params;
  const designId = Number(design);
  const versionId = Number(version);
  if ([design, version].some(value => !/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) < 1)) notFound();

  return <CatalogDesignReview key={`${design}/${version}`} designId={designId} versionId={versionId} />;
}
