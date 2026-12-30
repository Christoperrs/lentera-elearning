import { NextResponse } from 'next/server';
import { getDb, newId, parseSqliteDate } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { assertSameOrigin } from '@/lib/security';
import { formatZodError, submitAssignmentSchema } from '@/lib/validation';

export async function POST(request: Request, context: { params: Promise<{ assignmentId: string }> }) {
  const csrfErr = assertSameOrigin(request);
  if (csrfErr) return csrfErr;

  const auth = await requireRole('student');
  if (auth.response) return auth.response;

  const { assignmentId } = await context.params;
  const db = getDb();

  const asg = db
    .prepare('SELECT id, class_id, due_at, allow_late, status FROM assignments WHERE id = ?')
    .get(assignmentId) as
    | { id: string; class_id: string; due_at: string | null; allow_late: number; status: string }
    | undefined;
  if (!asg || asg.status === 'draft') {
    return NextResponse.json({ error: 'Tugas tidak ditemukan.' }, { status: 404 });
  }
  if (asg.status === 'closed') {
    return NextResponse.json({ error: 'Pengumpulan tugas sudah ditutup.' }, { status: 400 });
  }

  const enr = db
    .prepare('SELECT id FROM enrollments WHERE class_id = ? AND student_id = ?')
    .get(asg.class_id, auth.user.id);
  if (!enr) return NextResponse.json({ error: 'Anda belum terdaftar di kelas ini.' }, { status: 403 });

  const isLate = asg.due_at ? Date.now() > parseSqliteDate(asg.due_at) : false;
  if (isLate && asg.allow_late === 0) {
    return NextResponse.json({ error: 'Batas waktu pengumpulan tugas telah berakhir.' }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = submitAssignmentSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });

    const existing = db
      .prepare('SELECT id, status FROM assignment_submissions WHERE assignment_id = ? AND student_id = ?')
      .get(assignmentId, auth.user.id) as { id: string; status: string } | undefined;

    if (existing && existing.status === 'graded') {
      return NextResponse.json({ error: 'Tugas sudah dinilai dan tidak dapat diubah lagi.' }, { status: 400 });
    }

    const nextStatus = isLate ? 'late' : 'submitted';
    db.prepare(`
      INSERT INTO assignment_submissions (id, assignment_id, student_id, answer_text, attachment_url, status, submitted_at)
      VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(assignment_id, student_id) DO UPDATE SET
        answer_text = excluded.answer_text,
        attachment_url = excluded.attachment_url,
        status = excluded.status,
        submitted_at = datetime('now')
    `).run(newId('sub'), assignmentId, auth.user.id, parsed.data.answer_text, parsed.data.attachment_url, nextStatus);

    return NextResponse.json({ ok: true, status: nextStatus });
  } catch (err) {
    console.error('Submit assignment error:', err);
    return NextResponse.json({ error: 'Gagal mengumpulkan tugas.' }, { status: 500 });
  }
}
