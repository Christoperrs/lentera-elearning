import { NextResponse } from 'next/server';
import { deterministicShuffle, getDb, parseSqliteDate } from '@/lib/db';
import { requireUser } from '@/lib/auth';

export async function GET(_request: Request, context: { params: Promise<{ attemptId: string }> }) {
  const auth = await requireUser();
  if (auth.response) return auth.response;

  const { attemptId } = await context.params;
  const db = getDb();

  const attempt = db
    .prepare(`
      SELECT a.*, ex.title as exam_title, ex.description as exam_description,
             ex.duration_minutes, ex.extra_minutes, ex.passing_score, ex.status as exam_status,
             ex.started_at as exam_started_at, ex.teacher_id, ex.shuffle_questions,
             c.name as class_name,
             u.name as student_name, u.email as student_email, u.avatar_tone
      FROM exam_attempts a
      JOIN exams ex ON ex.id = a.exam_id
      JOIN classes c ON c.id = ex.class_id
      JOIN users u ON u.id = a.student_id
      WHERE a.id = ?
    `)
    .get(attemptId) as Record<string, unknown> | undefined;

  if (!attempt) {
    return NextResponse.json({ error: 'Sesi ujian tidak ditemukan.' }, { status: 404 });
  }

  const isTeacherOwner = auth.user.role === 'teacher' && attempt.teacher_id === auth.user.id;
  const isStudentOwner = auth.user.role === 'student' && attempt.student_id === auth.user.id;
  if (!isTeacherOwner && !isStudentOwner && auth.user.role !== 'admin') {
    return NextResponse.json({ error: 'Anda tidak memiliki akses ke sesi ini.' }, { status: 403 });
  }

  const hideKeys = isStudentOwner && attempt.status === 'in_progress';

  let rawQuestions = db
    .prepare('SELECT * FROM questions WHERE exam_id = ? ORDER BY order_index ASC, created_at ASC')
    .all(String(attempt.exam_id)) as Array<Record<string, unknown>>;

  // Deterministic per-student question shuffle when enabled
  if (Number(attempt.shuffle_questions) === 1 && hideKeys) {
    const seed = Number(attempt.question_seed) || 1337;
    rawQuestions = deterministicShuffle(rawQuestions, seed);
  }

  const answers = db
    .prepare('SELECT * FROM attempt_answers WHERE attempt_id = ?')
    .all(attemptId) as Array<Record<string, unknown>>;
  const answerMap = new Map<string, Record<string, unknown>>();
  answers.forEach((ans) => answerMap.set(String(ans.question_id), ans));

  const questions = rawQuestions.map((q) => {
    const ans = answerMap.get(String(q.id));
    const options = JSON.parse(String(q.options_json || '[]'));
    return {
      id: q.id,
      order_index: q.order_index,
      type: q.type,
      difficulty: q.difficulty,
      prompt: q.prompt,
      options,
      points: q.points,
      ...(hideKeys
        ? {}
        : {
            correct_option: q.correct_option,
            explanation: q.explanation,
          }),
      answer: ans
        ? {
            selected_option: ans.selected_option,
            essay_text: ans.essay_text,
            flagged: Boolean(ans.flagged),
            ...(hideKeys
              ? {}
              : {
                  is_correct: ans.is_correct === null ? null : Boolean(ans.is_correct),
                  points_awarded: ans.points_awarded,
                  teacher_feedback: ans.teacher_feedback,
                }),
          }
        : {
            selected_option: null,
            essay_text: '',
            flagged: false,
            ...(hideKeys ? {} : { is_correct: null, points_awarded: null, teacher_feedback: '' }),
          },
    };
  });

  const totalMinutes = Number(attempt.duration_minutes) + Number(attempt.extra_minutes);
  const baseMs = attempt.exam_started_at
    ? parseSqliteDate(String(attempt.exam_started_at))
    : parseSqliteDate(String(attempt.started_at));
  const remainingSeconds =
    attempt.status === 'in_progress'
      ? Math.max(0, Math.floor(totalMinutes * 60 - (Date.now() - baseMs) / 1000))
      : 0;

  const warnings = db
    .prepare(`
      SELECT id, message, created_at
      FROM proctor_events
      WHERE attempt_id = ? AND event_type = 'teacher_warning' AND acknowledged = 0
      ORDER BY created_at DESC
    `)
    .all(attemptId);

  const proctorEvents =
    isTeacherOwner || auth.user.role === 'admin'
      ? db
          .prepare('SELECT id, event_type, message, acknowledged, created_at FROM proctor_events WHERE attempt_id = ? ORDER BY created_at DESC')
          .all(attemptId)
      : [];

  return NextResponse.json({
    attempt: {
      id: attempt.id,
      exam_id: attempt.exam_id,
      exam_title: attempt.exam_title,
      exam_description: attempt.exam_description,
      class_name: attempt.class_name,
      student_name: attempt.student_name,
      student_email: attempt.student_email,
      avatar_tone: attempt.avatar_tone,
      status: attempt.status,
      exam_status: attempt.exam_status,
      passing_score: attempt.passing_score,
      duration_minutes: attempt.duration_minutes,
      extra_minutes: attempt.extra_minutes,
      started_at: attempt.started_at,
      submitted_at: attempt.submitted_at,
      auto_score: attempt.auto_score,
      manual_score: attempt.manual_score,
      total_score: attempt.total_score,
      max_score: attempt.max_score,
      proctor_status: attempt.proctor_status,
      remaining_seconds: remainingSeconds,
    },
    questions,
    warnings,
    proctorEvents,
  });
}
