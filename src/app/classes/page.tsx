import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';
import { ClassesClient } from '@/components/ClassesClient';

export default async function ClassesPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login');

  return (
    <AppShell user={user}>
      <ClassesClient role={user.role} />
    </AppShell>
  );
}
