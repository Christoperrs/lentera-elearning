import { NextResponse } from 'next/server';
import { getDb, parseSqliteDate } from '@/lib/db';
import { getCached, setCached } from '@/lib/cache';
import { requireUser } from '@/lib/auth';

interface CachedExamMeta {
  id: string;
  teacher_id: string;
  status: string;
  duration_minutes: number;
  extra_minutes: number;
  late_grace_seconds: number;
  started_at: string | null;
}

export async function GET(_request: Request, context: { params: Promise<{ attemptId: string }> }) {
  const auth = await requireUser();
  if (auth.response) return auth.response;

  const { attemptId } = await context.params;
  const db = getDb();

  const attempt = db
    .prepare('SELECT id, exam_id, student_id, status, started_at FROM exam_attempts WHERE id = ?')
    .get(attemptId) as
    | { id: string; exam_id: string; student_id: string; status: string; started_at: string }
    | undefined;

  if (!attempt) {
    return NextResponse.json({ error: 'Sesi ujian tidak ditemukan.' }, { status: 404 });
  }

  const cacheKey = `exam:meta:${attempt.exam_id}`;
  let exam = getCached<CachedExamMeta>(cacheKey);
  if (!exam) {
    exam = (db
      .prepare(
        'SELECT id, teacher_id, status, duration_minutes, extra_minutes, late_grace_seconds, started_at FROM exams WHERE id = ?'
      )
      .get(attempt.exam_id) as CachedExamMeta | undefined) || null;
    if (exam) setCached(cacheKey, exam, 3000);
  }
  if (!exam) {
    return NextResponse.json({ error: 'Ujian tidak ditemukan.' }, { status: 404 });
  }

  const isTeacherOwner = auth.user.role === 'teacher' && exam.teacher_id === auth.user.id;
  const isStudentOwner = auth.user.role === 'student' && attempt.student_id === auth.user.id;
  if (!isTeacherOwner && !isStudentOwner && auth.user.role !== 'admin') {
    return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });
  }

  const totalSeconds = (exam.duration_minutes + exam.extra_minutes) * 60;
  const baseMs = exam.started_at ? parseSqliteDate(exam.started_at) : parseSqliteDate(attempt.started_at);
  const remainingSeconds =
    attempt.status === 'in_progress'
      ? Math.max(0, Math.floor(totalSeconds - (Date.now() - baseMs) / 1000))
      : 0;

  const warnings = db
    .prepare(`
      SELECT id, message, created_at
      FROM proctor_events
      WHERE attempt_id = ? AND event_type = 'teacher_warning' AND acknowledged = 0
      ORDER BY created_at DESC
      LIMIT 5
    `)
    .all(attemptId);

  return NextResponse.json({
    status: attempt.status,
    exam_status: exam.status,
    remaining_seconds: remainingSeconds,
    extra_minutes: exam.extra_minutes,
    warnings,
  });
}
