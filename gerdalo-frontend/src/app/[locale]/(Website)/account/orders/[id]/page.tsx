import { notFound } from 'next/navigation';
import AccountOrder from '@/components/website/account/orders/AccountOrder';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id < 1) notFound();
  return <AccountOrder id={id} />;
}
