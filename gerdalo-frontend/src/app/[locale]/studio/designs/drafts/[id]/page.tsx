import { redirect } from 'next/navigation';

export default async function Page({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { id, locale } = await params;
  redirect((locale === 'fa' ? '' : '/' + locale) + '/editor/?project=' + encodeURIComponent(id));
}
