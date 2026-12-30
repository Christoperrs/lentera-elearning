import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export async function GET() {
  try {
    const db = getDb();
    const row = db.prepare('SELECT COUNT(*) as users FROM users').get() as { users: number };
    return NextResponse.json({
      status: 'ok',
      service: 'lentera-elearning',
      users: row.users,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Healthcheck error:', err);
    return NextResponse.json({ status: 'error' }, { status: 500 });
  }
}
