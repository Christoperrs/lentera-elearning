import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';
import { LiveProctorClient } from '@/components/LiveProctorClient';

export default async function LivePage() {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  if (user.role !== 'teacher') redirect('/dashboard');

  return (
    <AppShell user={user}>
      <LiveProctorClient />
    </AppShell>
  );
}
