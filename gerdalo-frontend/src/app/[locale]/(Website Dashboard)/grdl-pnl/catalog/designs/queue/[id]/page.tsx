import WorkReview from '@/components/website-dashboard/catalog/designs/WorkReview';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <WorkReview id={Number((await params).id)} />;
}
