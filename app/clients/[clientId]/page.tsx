import ClientWorkspace from '@/components/portal/ClientWorkspace';
export default async function Page({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  return <ClientWorkspace clientId={clientId} />;
}
