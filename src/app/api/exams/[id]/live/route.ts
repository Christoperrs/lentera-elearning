import { NextResponse } from 'next/server';
import { getDb, parseSqliteDate } from '@/lib/db';
import { requireRole } from '@/lib/auth';

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole('teacher');
  if (auth.response) return auth.response;

  const { id } = await context.params;
  const db = getDb();
  const exam = db
    .prepare(`
      SELECT ex.*, c.name as class_name,
             (SELECT COUNT(*) FROM questions q WHERE q.exam_id = ex.id) as question_count,
             (SELECT COUNT(*) FROM enrollments e WHERE e.class_id = ex.class_id) as enrolled_count
      FROM exams ex
      JOIN classes c ON c.id = ex.class_id
      WHERE ex.id = ? AND ex.teacher_id = ?
    `)
    .get(id, auth.user.id) as Record<string, unknown> | undefined;

  if (!exam) {
    return NextResponse.json({ error: 'Ujian tidak ditemukan.' }, { status: 404 });
  }

  const totalMinutes = Number(exam.duration_minutes) + Number(exam.extra_minutes);
  const startedMs = parseSqliteDate(exam.started_at as string | null);
  const remainingSeconds = Math.max(0, Math.floor(totalMinutes * 60 - (Date.now() - startedMs) / 1000));

  const attempts = db
    .prepare(`
      SELECT a.*, u.name as student_name, u.email as student_email, u.avatar_tone,
             (SELECT COUNT(*) FROM attempt_answers aa WHERE aa.attempt_id = a.id
              AND (aa.selected_option IS NOT NULL OR LENGTH(TRIM(aa.essay_text)) > 0)) as answered_count
      FROM exam_attempts a
      JOIN users u ON u.id = a.student_id
      WHERE a.exam_id = ?
      ORDER BY CASE a.proctor_status WHEN 'flagged' THEN 0 WHEN 'ok' THEN 1 ELSE 2 END,
               a.last_active_at DESC
    `)
    .all(id) as Array<Record<string, unknown>>;

  // Eliminate N+1 query: fetch ALL proctor events for this exam in ONE indexed query
  const allEvents = db
    .prepare(`
      SELECT pe.id, pe.attempt_id, pe.event_type, pe.message, pe.acknowledged, pe.created_at
      FROM proctor_events pe
      JOIN exam_attempts a ON a.id = pe.attempt_id
      WHERE a.exam_id = ?
      ORDER BY pe.created_at DESC
    `)
    .all(id) as Array<{
    id: string;
    attempt_id: string;
    event_type: string;
    message: string;
    acknowledged: number;
    created_at: string;
  }>;

  const eventsByAttempt = new Map<string, typeof allEvents>();
  for (const ev of allEvents) {
    const arr = eventsByAttempt.get(ev.attempt_id);
    if (arr) arr.push(ev);
    else eventsByAttempt.set(ev.attempt_id, [ev]);
  }

  const participants = attempts.map((a) => ({
    id: a.id,
    student_id: a.student_id,
    student_name: a.student_name,
    student_email: a.student_email,
    avatar_tone: a.avatar_tone,
    status: a.status,
    proctor_status: a.proctor_status,
    answered_count: a.answered_count,
    total_score: a.total_score,
    max_score: a.max_score,
    last_active_at: a.last_active_at,
    events: eventsByAttempt.get(String(a.id)) || [],
  }));

  const enrolledStudents = db
    .prepare(`
      SELECT u.id, u.name, u.email, u.avatar_tone
      FROM enrollments e
      JOIN users u ON u.id = e.student_id
      WHERE e.class_id = ?
        AND u.id NOT IN (SELECT student_id FROM exam_attempts WHERE exam_id = ?)
    `)
    .all(String(exam.class_id), id);

  return NextResponse.json({
    exam: {
      id: exam.id,
      title: exam.title,
      class_name: exam.class_name,
      status: exam.status,
      question_count: exam.question_count,
      enrolled_count: exam.enrolled_count,
      duration_minutes: exam.duration_minutes,
      extra_minutes: exam.extra_minutes,
      remaining_seconds: remainingSeconds,
      started_at: exam.started_at,
    },
    summary: {
      writing: attempts.filter((a) => a.status === 'in_progress').length,
      finished: attempts.filter((a) => a.status === 'submitted' || a.status === 'graded').length,
      flagged: attempts.filter((a) => a.proctor_status === 'flagged').length,
      not_started: enrolledStudents.length,
    },
    participants,
    not_started: enrolledStudents,
  });
}
