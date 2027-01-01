import { notFound } from 'next/navigation';
import ReadyCatalogWizard from '@/components/website-dashboard/catalog/ready/ReadyCatalogWizard';
import panelMessages from "@/dictionaries/fa/panel.json";

export const metadata = { title: panelMessages.products_itemPage.title };

export default async function Page({ params }: { params: Promise<{ item: string }> }) {
  const { item } = await params;
  const id = item === 'new' ? null : Number(item);
  if (id !== null && (!/^\d+$/.test(item) || !Number.isSafeInteger(id) || id < 1)) notFound();

  return <ReadyCatalogWizard key={item} id={id} />;
}
