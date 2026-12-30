import { NextResponse } from 'next/server';
import { getDb, newId } from '@/lib/db';
import { requireRoles } from '@/lib/auth';
import { assertSameOrigin } from '@/lib/security';
import { formatZodError, updateAttendanceSchema } from '@/lib/validation';

export async function PATCH(request: Request, context: { params: Promise<{ sessionId: string }> }) {
  const csrfErr = assertSameOrigin(request);
  if (csrfErr) return csrfErr;

  const auth = await requireRoles(['teacher', 'admin']);
  if (auth.response) return auth.response;

  const { sessionId } = await context.params;
  const db = getDb();
  const ses = db
    .prepare('SELECT s.*, c.teacher_id FROM attendance_sessions s JOIN classes c ON c.id = s.class_id WHERE s.id = ?')
    .get(sessionId) as { id: string; class_id: string; teacher_id: string } | undefined;
  if (!ses) return NextResponse.json({ error: 'Sesi presensi tidak ditemukan.' }, { status: 404 });
  if (auth.user.role === 'teacher' && ses.teacher_id !== auth.user.id) {
    return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });
  }

  try {
    const body = await request.json();
    const parsed = updateAttendanceSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });

    if (parsed.data.action === 'close') {
      db.prepare("UPDATE attendance_sessions SET status = 'closed', closed_at = datetime('now') WHERE id = ?").run(sessionId);
      return NextResponse.json({ ok: true, status: 'closed' });
    }
    if (parsed.data.action === 'reopen') {
      db.prepare("UPDATE attendance_sessions SET status = 'open', closed_at = NULL WHERE id = ?").run(sessionId);
      return NextResponse.json({ ok: true, status: 'open' });
    }
    if (!parsed.data.student_id || !parsed.data.status) {
      return NextResponse.json({ error: 'Siswa dan status kehadiran wajib dipilih.' }, { status: 400 });
    }

    db.prepare(`
      INSERT INTO attendance_records (id, session_id, student_id, status, note, checked_in_at)
      VALUES (?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(session_id, student_id) DO UPDATE SET
        status = excluded.status,
        note = excluded.note,
        checked_in_at = datetime('now')
    `).run(newId('ar'), sessionId, parsed.data.student_id, parsed.data.status, parsed.data.note);

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Update attendance error:', err);
    return NextResponse.json({ error: 'Gagal memperbarui presensi.' }, { status: 500 });
  }
}
