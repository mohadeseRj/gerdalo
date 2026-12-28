import { redirect } from '@/i18n/routing';

export default async function AllProductsPage({ params, searchParams }: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string>>;
}) {
  const [{ locale }, input] = await Promise.all([params, searchParams]);
  const query = new URLSearchParams(input);
  query.set('type', input.view === 'categories' ? 'raw' : input.type || 'ready');
  if (input.view === 'bestsellers') query.set('sort', 'bestseller');
  if (input.discounted === '1') query.set('discount', '1');
  query.delete('view');
  query.delete('discounted');
  redirect({ href: '/products?' + query, locale });
}