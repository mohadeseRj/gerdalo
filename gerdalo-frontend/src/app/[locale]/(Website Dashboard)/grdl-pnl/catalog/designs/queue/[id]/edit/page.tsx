import WorkForm from '@/components/designer/works/WorkForm';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <WorkForm id={Number((await params).id)} brand />;
}
