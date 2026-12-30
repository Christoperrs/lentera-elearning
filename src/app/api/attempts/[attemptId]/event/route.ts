import { NextResponse } from 'next/server';
import { getDb, newId } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { formatZodError, proctorEventSchema } from '@/lib/validation';

export async function POST(request: Request, context: { params: Promise<{ attemptId: string }> }) {
  const auth = await requireUser();
  if (auth.response) return auth.response;

  const { attemptId } = await context.params;
  const db = getDb();

  const attempt = db
    .prepare(`
      SELECT a.id, a.student_id, a.status, ex.teacher_id
      FROM exam_attempts a
      JOIN exams ex ON ex.id = a.exam_id
      WHERE a.id = ?
    `)
    .get(attemptId) as { id: string; student_id: string; status: string; teacher_id: string } | undefined;

  if (!attempt) {
    return NextResponse.json({ error: 'Sesi ujian tidak ditemukan.' }, { status: 404 });
  }

  try {
    const body = await request.json();
    const parsed = proctorEventSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
    }

    const { event_type, message, event_id } = parsed.data;
    const isTeacherOwner = auth.user.role === 'teacher' && attempt.teacher_id === auth.user.id;
    const isStudentOwner = auth.user.role === 'student' && attempt.student_id === auth.user.id;

    if (event_type === 'teacher_warning' || event_type === 'dismissed') {
      if (!isTeacherOwner) {
        return NextResponse.json({ error: 'Hanya guru pengawas yang dapat melakukan aksi ini.' }, { status: 403 });
      }
      if (event_type === 'teacher_warning') {
        const msg = message || 'Harap fokus pada layar ujian dan hindari berpindah tab.';
        db.prepare(`
          INSERT INTO proctor_events (id, attempt_id, event_type, message, acknowledged)
          VALUES (?, ?, 'teacher_warning', ?, 0)
        `).run(newId('pe'), attemptId, msg);
        return NextResponse.json({ ok: true, message: msg });
      }
      db.prepare("UPDATE exam_attempts SET proctor_status = 'dismissed' WHERE id = ?").run(attemptId);
      db.prepare(`
        INSERT INTO proctor_events (id, attempt_id, event_type, message, acknowledged)
        VALUES (?, ?, 'dismissed', 'Ditandai aman oleh pengawas', 1)
      `).run(newId('pe'), attemptId);
      return NextResponse.json({ ok: true, proctor_status: 'dismissed' });
    }

    // Student actions
    if (!isStudentOwner) {
      return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });
    }

    if (event_type === 'ack_warning') {
      if (event_id) {
        db.prepare("UPDATE proctor_events SET acknowledged = 1 WHERE id = ? AND attempt_id = ?").run(event_id, attemptId);
      } else {
        db.prepare("UPDATE proctor_events SET acknowledged = 1 WHERE attempt_id = ? AND event_type = 'teacher_warning'").run(attemptId);
      }
      return NextResponse.json({ ok: true });
    }

    if (attempt.status !== 'in_progress') {
      return NextResponse.json({ ok: true, ignored: true });
    }

    const defaultMsg: Record<string, string> = {
      tab_switch: 'Berpindah dari tab ujian ke halaman lain',
      window_blur: 'Jendela browser kehilangan fokus',
      copy_attempt: 'Mencoba menyalin teks soal',
    };
    db.prepare(`
      INSERT INTO proctor_events (id, attempt_id, event_type, message, acknowledged)
      VALUES (?, ?, ?, ?, 0)
    `).run(newId('pe'), attemptId, event_type, message || defaultMsg[event_type] || event_type);

    const countRow = db
      .prepare(`
        SELECT COUNT(*) as count FROM proctor_events
        WHERE attempt_id = ? AND event_type IN ('tab_switch', 'window_blur', 'copy_attempt')
      `)
      .get(attemptId) as { count: number };

    if (event_type === 'tab_switch' || countRow.count >= 2) {
      db.prepare("UPDATE exam_attempts SET proctor_status = 'flagged', last_active_at = datetime('now') WHERE id = ?").run(attemptId);
    }

    return NextResponse.json({ ok: true, event_count: countRow.count });
  } catch (err) {
    console.error('Proctor event error:', err);
    return NextResponse.json({ error: 'Gagal mencatat aktivitas pengawasan.' }, { status: 500 });
  }
}
