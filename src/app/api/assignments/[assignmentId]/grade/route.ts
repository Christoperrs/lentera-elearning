import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireRoles } from '@/lib/auth';
import { assertSameOrigin } from '@/lib/security';
import { formatZodError, gradeAssignmentSchema } from '@/lib/validation';

export async function POST(request: Request, context: { params: Promise<{ assignmentId: string }> }) {
  const csrfErr = assertSameOrigin(request);
  if (csrfErr) return csrfErr;

  const auth = await requireRoles(['teacher', 'admin']);
  if (auth.response) return auth.response;

  const { assignmentId } = await context.params;
  const db = getDb();
  const asg = db
    .prepare('SELECT a.id, a.max_score, c.teacher_id FROM assignments a JOIN classes c ON c.id = a.class_id WHERE a.id = ?')
    .get(assignmentId) as { id: string; max_score: number; teacher_id: string } | undefined;
  if (!asg) return NextResponse.json({ error: 'Tugas tidak ditemukan.' }, { status: 404 });
  if (auth.user.role === 'teacher' && asg.teacher_id !== auth.user.id) {
    return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });
  }

  try {
    const body = await request.json();
    const parsed = gradeAssignmentSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });

    const clamped = Math.min(asg.max_score, Math.max(0, parsed.data.score));
    const info = db
      .prepare(`
        UPDATE assignment_submissions
        SET score = ?, teacher_feedback = ?, status = ?, graded_at = datetime('now')
        WHERE assignment_id = ? AND student_id = ?
      `)
      .run(clamped, parsed.data.teacher_feedback, parsed.data.status, assignmentId, parsed.data.student_id);

    if (info.changes === 0) {
      return NextResponse.json({ error: 'Pengumpulan tugas siswa tidak ditemukan.' }, { status: 404 });
    }
    return NextResponse.json({ ok: true, score: clamped, status: parsed.data.status });
  } catch (err) {
    console.error('Grade assignment error:', err);
    return NextResponse.json({ error: 'Gagal menyimpan nilai tugas.' }, { status: 500 });
  }
}
