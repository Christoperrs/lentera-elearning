import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { getSessionUser } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';
import { GradingClient } from '@/components/GradingClient';

export default async function GradingPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  if (user.role !== 'teacher') redirect('/dashboard');

  return (
    <AppShell user={user}>
      <Suspense fallback={<div className="card" style={{ padding: '2rem', textAlign: 'center' }}>Memuat...</div>}>
        <GradingClient />
      </Suspense>
    </AppShell>
  );
}
