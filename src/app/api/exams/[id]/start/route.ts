import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { getDb, newId, parseSqliteDate, runImmediateTx } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { assertSameOrigin } from '@/lib/security';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const csrfErr = assertSameOrigin(request);
  if (csrfErr) return csrfErr;

  const auth = await requireRole('student');
  if (auth.response) return auth.response;

  const { id } = await context.params;
  const db = getDb();

  const exam = db
    .prepare('SELECT id, class_id, status, duration_minutes, extra_minutes, started_at FROM exams WHERE id = ?')
    .get(id) as
    | {
        id: string;
        class_id: string;
        status: string;
        duration_minutes: number;
        extra_minutes: number;
        started_at: string | null;
      }
    | undefined;

  if (!exam) {
    return NextResponse.json({ error: 'Ujian tidak ditemukan.' }, { status: 404 });
  }

  const enrolled = db
    .prepare('SELECT id FROM enrollments WHERE class_id = ? AND student_id = ?')
    .get(exam.class_id, auth.user.id);
  if (!enrolled) {
    return NextResponse.json({ error: 'Anda belum terdaftar di kelas ujian ini.' }, { status: 403 });
  }

  const ptsRow = db
    .prepare('SELECT COALESCE(SUM(points), 0) as total_points FROM questions WHERE exam_id = ?')
    .get(id) as { total_points: number };

  const attemptRes = runImmediateTx(db, () => {
    const existing = db
      .prepare('SELECT id, status, started_at FROM exam_attempts WHERE exam_id = ? AND student_id = ?')
      .get(id, auth.user.id) as { id: string; status: string; started_at: string } | undefined;

    if (existing) {
      return { existed: true, attemptId: existing.id, status: existing.status, startedAt: existing.started_at };
    }

    if (exam.status !== 'live') {
      return { blocked: true };
    }

    const attemptId = newId('att');
    const seed = crypto.randomInt(1000, 999999);
    db.prepare(`
      INSERT INTO exam_attempts (id, exam_id, student_id, status, started_at, max_score, proctor_status, question_seed, last_active_at)
      VALUES (?, ?, ?, 'in_progress', datetime('now'), ?, 'ok', ?, datetime('now'))
    `).run(attemptId, id, auth.user.id, ptsRow.total_points || 100, seed);

    return { existed: false, attemptId, status: 'in_progress', startedAt: new Date().toISOString() };
  });

  if ('blocked' in attemptRes) {
    return NextResponse.json({ error: 'Ujian belum dibuka atau sudah berakhir.' }, { status: 400 });
  }

  const totalMinutes = exam.duration_minutes + exam.extra_minutes;
  const baseMs = exam.started_at ? parseSqliteDate(exam.started_at) : parseSqliteDate(attemptRes.startedAt);
  const remainingSeconds = Math.max(0, Math.floor(totalMinutes * 60 - (Date.now() - baseMs) / 1000));

  return NextResponse.json(
    {
      attemptId: attemptRes.attemptId,
      status: attemptRes.status,
      remaining_seconds: remainingSeconds,
    },
    { status: attemptRes.existed ? 200 : 201 }
  );
}
