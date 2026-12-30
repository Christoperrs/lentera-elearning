import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';
import { ClassDetailClient } from '@/components/ClassDetailClient';

export default async function ClassDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  const { id } = await params;

  return (
    <AppShell user={user}>
      <ClassDetailClient classId={id} role={user.role} />
    </AppShell>
  );
}
