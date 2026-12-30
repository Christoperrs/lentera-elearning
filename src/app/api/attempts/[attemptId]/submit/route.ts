import { NextResponse } from 'next/server';
import { getDb, newId, parseSqliteDate, runImmediateTx } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { assertSameOrigin, logAudit } from '@/lib/security';
import { submitExamSchema } from '@/lib/validation';

export async function POST(request: Request, context: { params: Promise<{ attemptId: string }> }) {
  const csrfErr = assertSameOrigin(request);
  if (csrfErr) return csrfErr;

  const auth = await requireRole('student');
  if (auth.response) return auth.response;

  const { attemptId } = await context.params;
  const db = getDb();

  let answersPayload: Array<{
    question_id: string;
    selected_option?: number | null;
    essay_text?: string;
    flagged?: boolean;
  }> = [];
  let idempotencyKey: string | null = null;

  try {
    const raw = await request.text();
    if (raw) {
      const parsed = submitExamSchema.safeParse(JSON.parse(raw));
      if (parsed.success) {
        answersPayload = parsed.data.answers || [];
        idempotencyKey = parsed.data.idempotency_key || null;
      }
    }
  } catch {
    // Allow empty POST body
  }

  // Pre-fetch attempt ownership outside write lock
  const meta = db
    .prepare(`
      SELECT a.id, a.exam_id, a.student_id, a.status, a.started_at, a.auto_score, a.total_score, a.max_score,
             ex.duration_minutes, ex.extra_minutes, ex.late_grace_seconds, ex.started_at as exam_started_at
      FROM exam_attempts a
      JOIN exams ex ON ex.id = a.exam_id
      WHERE a.id = ? AND a.student_id = ?
    `)
    .get(attemptId, auth.user.id) as
    | {
        id: string;
        exam_id: string;
        student_id: string;
        status: string;
        started_at: string;
        auto_score: number;
        total_score: number;
        max_score: number;
        duration_minutes: number;
        extra_minutes: number;
        late_grace_seconds: number;
        exam_started_at: string | null;
      }
    | undefined;

  if (!meta) {
    return NextResponse.json({ error: 'Sesi ujian tidak ditemukan.' }, { status: 404 });
  }
  if (meta.status !== 'in_progress') {
    return NextResponse.json({
      ok: true,
      status: meta.status,
      alreadySubmitted: true,
      auto_score: meta.auto_score,
      total_score: meta.total_score,
      max_score: meta.max_score,
    });
  }

  // Server-side deadline check (gracefully accepts answers flush even if past deadline so auto-submit always works)
  const totalSec = (meta.duration_minutes + meta.extra_minutes) * 60 + (meta.late_grace_seconds || 30);
  const baseMs = meta.exam_started_at ? parseSqliteDate(meta.exam_started_at) : parseSqliteDate(meta.started_at);
  const isLateFinalize = Date.now() > baseMs + totalSec * 1000;

  // Prepare statements once outside loop for maximum throughput during thundering herd
  const selectAttemptStatus = db.prepare('SELECT status, auto_score, total_score, max_score FROM exam_attempts WHERE id = ?');
  const selectQuestions = db.prepare('SELECT id, type, correct_option, points FROM questions WHERE exam_id = ?');
  const selectAnswers = db.prepare('SELECT id, question_id, selected_option, essay_text, flagged FROM attempt_answers WHERE attempt_id = ?');
  const upsertAnswerStmt = db.prepare(`
    INSERT INTO attempt_answers (id, attempt_id, question_id, selected_option, essay_text, flagged, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(attempt_id, question_id) DO UPDATE SET
      selected_option = excluded.selected_option,
      essay_text = excluded.essay_text,
      flagged = excluded.flagged,
      updated_at = datetime('now')
  `);
  const updateGradedStmt = db.prepare(`
    UPDATE attempt_answers
    SET is_correct = ?, points_awarded = ?, graded_at = datetime('now')
    WHERE attempt_id = ? AND question_id = ?
  `);
  const insertBlankGradedStmt = db.prepare(`
    INSERT INTO attempt_answers (id, attempt_id, question_id, selected_option, essay_text, is_correct, points_awarded, graded_at)
    VALUES (?, ?, ?, NULL, '', 0, 0, datetime('now'))
    ON CONFLICT(attempt_id, question_id) DO UPDATE SET
      is_correct = 0, points_awarded = 0, graded_at = datetime('now')
  `);
  const insertBlankEssayStmt = db.prepare(`
    INSERT OR IGNORE INTO attempt_answers (id, attempt_id, question_id, selected_option, essay_text)
    VALUES (?, ?, ?, NULL, '')
  `);
  const finalizeAttemptStmt = db.prepare(`
    UPDATE exam_attempts
    SET status = ?, submitted_at = datetime('now'), last_active_at = datetime('now'),
        auto_score = ?, manual_score = 0, total_score = ?, max_score = ?,
        submit_idempotency_key = COALESCE(?, submit_idempotency_key)
    WHERE id = ? AND status = 'in_progress'
  `);

  const questions = selectQuestions.all(meta.exam_id) as Array<{
    id: string;
    type: string;
    correct_option: number | null;
    points: number;
  }>;
  const validQIds = new Set(questions.map((q) => q.id));

  try {
    const result = runImmediateTx(db, () => {
      // Atomic idempotency guard INSIDE the IMMEDIATE write lock
      const current = selectAttemptStatus.get(attemptId) as {
        status: string;
        auto_score: number;
        total_score: number;
        max_score: number;
      };
      if (current.status !== 'in_progress') {
        return {
          alreadySubmitted: true,
          status: current.status,
          auto_score: current.auto_score,
          total_score: current.total_score,
          max_score: current.max_score,
          has_essay_pending: current.status === 'submitted',
        };
      }

      // Flush final snapshot answers atomically if provided
      const existingRows = selectAnswers.all(attemptId) as Array<{
        id: string;
        question_id: string;
        selected_option: number | null;
        essay_text: string;
        flagged: number;
      }>;
      const ansMap = new Map(existingRows.map((r) => [r.question_id, r]));

      for (const incoming of answersPayload) {
        if (!validQIds.has(incoming.question_id)) continue;
        const prev = ansMap.get(incoming.question_id);
        const nextSel = incoming.selected_option === undefined ? prev?.selected_option ?? null : incoming.selected_option;
        const nextEssay = incoming.essay_text === undefined ? prev?.essay_text ?? '' : incoming.essay_text;
        const nextFlag = incoming.flagged === undefined ? prev?.flagged ?? 0 : incoming.flagged ? 1 : 0;
        upsertAnswerStmt.run(newId('ans'), attemptId, incoming.question_id, nextSel, nextEssay, nextFlag);
        ansMap.set(incoming.question_id, {
          id: prev?.id || 'flushed',
          question_id: incoming.question_id,
          selected_option: nextSel,
          essay_text: nextEssay,
          flagged: nextFlag,
        });
      }

      let autoScore = 0;
      let maxScore = 0;
      let hasEssay = false;

      for (const q of questions) {
        maxScore += q.points;
        const ans = ansMap.get(q.id);
        if (q.type === 'mcq') {
          const isCorrect = ans && ans.selected_option !== null && ans.selected_option === q.correct_option ? 1 : 0;
          const awarded = isCorrect ? q.points : 0;
          autoScore += awarded;
          if (ans) {
            updateGradedStmt.run(isCorrect, awarded, attemptId, q.id);
          } else {
            insertBlankGradedStmt.run(newId('ans'), attemptId, q.id);
          }
        } else {
          hasEssay = true;
          if (!ans) {
            insertBlankEssayStmt.run(newId('ans'), attemptId, q.id);
          }
        }
      }

      const nextStatus = hasEssay ? 'submitted' : 'graded';
      const resolvedMax = maxScore || 100;
      finalizeAttemptStmt.run(nextStatus, autoScore, autoScore, resolvedMax, idempotencyKey, attemptId);

      return {
        alreadySubmitted: false,
        status: nextStatus,
        auto_score: autoScore,
        total_score: autoScore,
        max_score: resolvedMax,
        has_essay_pending: hasEssay,
      };
    });

    if (!result.alreadySubmitted) {
      logAudit(auth.user.id, 'exam_submitted', 'exam_attempt', attemptId, request, {
        exam_id: meta.exam_id,
        auto_score: result.auto_score,
        late_finalize: isLateFinalize,
      });
    }

    return NextResponse.json({ ok: true, late_finalize: isLateFinalize, ...result });
  } catch (err) {
    console.error('Submit exam error:', err);
    return NextResponse.json({ error: 'Server sedang sibuk, silakan coba kirim ulang.' }, { status: 503 });
  }
}
