import { NextResponse } from 'next/server';
import { getDb, newId } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { assertSameOrigin } from '@/lib/security';

export async function POST(request: Request, context: { params: Promise<{ sessionId: string }> }) {
  const csrfErr = assertSameOrigin(request);
  if (csrfErr) return csrfErr;

  const auth = await requireRole('student');
  if (auth.response) return auth.response;

  const { sessionId } = await context.params;
  const db = getDb();
  const ses = db
    .prepare('SELECT id, class_id, status FROM attendance_sessions WHERE id = ?')
    .get(sessionId) as { id: string; class_id: string; status: string } | undefined;

  if (!ses) return NextResponse.json({ error: 'Sesi presensi tidak ditemukan.' }, { status: 404 });
  if (ses.status !== 'open') {
    return NextResponse.json({ error: 'Sesi presensi sudah ditutup.' }, { status: 400 });
  }

  const enr = db
    .prepare('SELECT id FROM enrollments WHERE class_id = ? AND student_id = ?')
    .get(ses.class_id, auth.user.id);
  if (!enr) return NextResponse.json({ error: 'Anda belum terdaftar di kelas ini.' }, { status: 403 });

  db.prepare(`
    INSERT INTO attendance_records (id, session_id, student_id, status, note, checked_in_at)
    VALUES (?, ?, ?, 'hadir', 'Presensi mandiri online', datetime('now'))
    ON CONFLICT(session_id, student_id) DO UPDATE SET
      status = 'hadir',
      checked_in_at = datetime('now')
  `).run(newId('ar'), sessionId, auth.user.id);

  return NextResponse.json({ ok: true, status: 'hadir' });
}
