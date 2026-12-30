import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireUser } from '@/lib/auth';

export async function GET() {
  const auth = await requireUser();
  if (auth.response) return auth.response;

  const db = getDb();
  const announcements = db
    .prepare(`
      SELECT a.*, u.name as author_name, u.role as author_role
      FROM announcements a
      JOIN users u ON u.id = a.author_id
      WHERE a.class_id IS NULL
      ORDER BY a.is_pinned DESC, a.created_at DESC
      LIMIT 10
    `)
    .all();

  return NextResponse.json({ announcements });
}
