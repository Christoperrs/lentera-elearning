import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { ExamRunnerClient } from '@/components/ExamRunnerClient';

export default async function TakeExamPage({ params }: { params: Promise<{ examId: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  if (user.role !== 'student') redirect('/dashboard');
  const { examId } = await params;

  return <ExamRunnerClient examId={examId} />;
}
