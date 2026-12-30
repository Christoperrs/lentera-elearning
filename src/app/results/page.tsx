import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';
import { ResultsListClient } from '@/components/ResultsListClient';

export default async function ResultsPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login');

  return (
    <AppShell user={user}>
      <ResultsListClient />
    </AppShell>
  );
}
