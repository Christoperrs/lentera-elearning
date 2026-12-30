import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';
import { ExamBuilderClient } from '@/components/ExamBuilderClient';

export default async function EditExamPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  if (user.role !== 'teacher') redirect('/dashboard');
  const { id } = await params;

  return (
    <AppShell user={user}>
      <ExamBuilderClient examId={id} />
    </AppShell>
  );
}
