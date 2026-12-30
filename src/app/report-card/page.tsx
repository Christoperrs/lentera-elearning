import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';
import { ReportCardClient } from '@/components/ReportCardClient';

export default async function ReportCardPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  if (user.role !== 'student') redirect('/dashboard');

  return (
    <AppShell user={user}>
      <ReportCardClient />
    </AppShell>
  );
}
