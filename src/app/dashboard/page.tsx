import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';
import { BentoBoard } from '@/components/BentoBoard';
import { StudentDashboard } from '@/components/StudentDashboard';

export default async function DashboardPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  if (user.role === 'admin') redirect('/admin');

  return (
    <AppShell user={user}>
      {user.role === 'teacher' ? <BentoBoard /> : <StudentDashboard />}
    </AppShell>
  );
}
