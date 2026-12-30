import { NextResponse } from 'next/server';
import { getDb, parseSqliteDate } from '@/lib/db';
import { invalidateCache } from '@/lib/cache';
import { requireRole } from '@/lib/auth';
import { assertSameOrigin, logAudit } from '@/lib/security';
import { extendExamSchema, formatZodError } from '@/lib/validation';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const csrfErr = assertSameOrigin(request);
  if (csrfErr) return csrfErr;

  const auth = await requireRole('teacher');
  if (auth.response) return auth.response;

  const { id } = await context.params;
  const db = getDb();
  const exam = db
    .prepare('SELECT id, duration_minutes, extra_minutes, started_at FROM exams WHERE id = ? AND teacher_id = ?')
    .get(id, auth.user.id) as
    | { id: string; duration_minutes: number; extra_minutes: number; started_at: string | null }
    | undefined;

  if (!exam) {
    return NextResponse.json({ error: 'Ujian tidak ditemukan.' }, { status: 404 });
  }

  let minutes = 10;
  try {
    const body = await request.json();
    const parsed = extendExamSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
    }
    minutes = parsed.data.minutes;
  } catch {
    minutes = 10;
  }

  const nextExtra = exam.extra_minutes + minutes;
  db.prepare('UPDATE exams SET extra_minutes = ? WHERE id = ?').run(nextExtra, id);
  invalidateCache(`exam:meta:${id}`);
  logAudit(auth.user.id, 'exam_extended', 'exam', id, request, { added_minutes: minutes, extra_minutes: nextExtra });

  const totalMinutes = exam.duration_minutes + nextExtra;
  const startedMs = parseSqliteDate(exam.started_at);
  const remainingSeconds = Math.max(0, Math.floor(totalMinutes * 60 - (Date.now() - startedMs) / 1000));

  return NextResponse.json({
    ok: true,
    added_minutes: minutes,
    extra_minutes: nextExtra,
    remaining_seconds: remainingSeconds,
  });
}
