import { redirect } from '@/i18n/routing';

/** Order notices link to one order; until its page exists they land on the list instead of a missing page. */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  redirect({ href: '/account/orders', locale });
}
