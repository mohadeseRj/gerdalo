import { notFound } from 'next/navigation';
import JobDetail from '@/components/designer/jobs/JobDetail';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  return <JobDetail id={id} />;
}
