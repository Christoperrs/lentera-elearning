import { NextResponse } from 'next/server';
import { getDb, newId } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { assertSameOrigin, logAudit } from '@/lib/security';
import { createAnnouncementSchema, formatZodError } from '@/lib/validation';

export async function POST(request: Request) {
  const csrfErr = assertSameOrigin(request);
  if (csrfErr) return csrfErr;

  const auth = await requireRole('admin');
  if (auth.response) return auth.response;

  try {
    const body = await request.json();
    const parsed = createAnnouncementSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });

    const db = getDb();
    const annId = newId('ann');
    db.prepare(`
      INSERT INTO announcements (id, class_id, author_id, title, body, is_pinned)
      VALUES (?, NULL, ?, ?, ?, ?)
    `).run(annId, auth.user.id, parsed.data.title, parsed.data.body, parsed.data.is_pinned ? 1 : 0);

    logAudit(auth.user.id, 'school_announcement_created', 'announcement', annId, request, {
      title: parsed.data.title,
    });
    const created = db
      .prepare('SELECT a.*, u.name as author_name, u.role as author_role FROM announcements a JOIN users u ON u.id = a.author_id WHERE a.id = ?')
      .get(annId);
    return NextResponse.json({ announcement: created }, { status: 201 });
  } catch (err) {
    console.error('Admin announcement error:', err);
    return NextResponse.json({ error: 'Gagal menerbitkan pengumuman sekolah.' }, { status: 500 });
  }
}
