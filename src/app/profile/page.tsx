import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';
import { ProfileClient } from '@/components/ProfileClient';

export default async function ProfilePage() {
  const user = await getSessionUser();
  if (!user) redirect('/login');

  return (
    <AppShell user={user}>
      <ProfileClient initialUser={user} />
    </AppShell>
  );
}
