import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';
import { AdminPanelClient } from '@/components/AdminPanelClient';

export default async function AdminPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin') redirect('/dashboard');

  return (
    <AppShell user={user}>
      <AdminPanelClient />
    </AppShell>
  );
}
