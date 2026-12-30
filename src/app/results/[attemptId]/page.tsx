import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';
import { ResultDetailClient } from '@/components/ResultDetailClient';

export default async function ResultDetailPage({ params }: { params: Promise<{ attemptId: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  const { attemptId } = await params;

  return (
    <AppShell user={user}>
      <ResultDetailClient attemptId={attemptId} />
    </AppShell>
  );
}
