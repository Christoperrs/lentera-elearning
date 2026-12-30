import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';
import { ExamsListClient } from '@/components/ExamsListClient';

export default async function ExamsPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  if (user.role !== 'teacher') redirect('/dashboard');

  return (
    <AppShell user={user}>
      <ExamsListClient />
    </AppShell>
  );
}
