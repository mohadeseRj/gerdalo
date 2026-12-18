import { notFound } from 'next/navigation';
import ReadyCatalogWizard from '@/components/website-dashboard/catalog/ready/ReadyCatalogWizard';

export const metadata = { title: 'محصول آماده' };

export default async function Page({ params }: { params: Promise<{ item: string }> }) {
  const { item } = await params;
  const id = item === 'new' ? null : Number(item);
  if (id !== null && (!/^\d+$/.test(item) || !Number.isSafeInteger(id) || id < 1)) notFound();

  return <ReadyCatalogWizard key={item} id={id} />;
}
