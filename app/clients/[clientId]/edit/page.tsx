import ClientEditor from '@/components/portal/ClientEditor';
export default async function Page({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  return <ClientEditor clientId={clientId} />;
}
