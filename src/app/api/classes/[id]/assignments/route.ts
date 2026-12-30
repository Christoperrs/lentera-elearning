import { NextResponse } from 'next/server';
import { getDb, newId } from '@/lib/db';
import { requireRoles, requireUser } from '@/lib/auth';
import { assertSameOrigin, logAudit } from '@/lib/security';
import { createAssignmentSchema, formatZodError } from '@/lib/validation';

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (auth.response) return auth.response;

  const { id } = await context.params;
  const db = getDb();
  const cls = db.prepare('SELECT id, teacher_id FROM classes WHERE id = ?').get(id) as
    | { id: string; teacher_id: string }
    | undefined;
  if (!cls) return NextResponse.json({ error: 'Kelas tidak ditemukan.' }, { status: 404 });

  const isManager = auth.user.role === 'admin' || (auth.user.role === 'teacher' && cls.teacher_id === auth.user.id);
  if (!isManager) {
    const enr = db.prepare('SELECT id FROM enrollments WHERE class_id = ? AND student_id = ?').get(id, auth.user.id);
    if (!enr) return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });
  }

  if (isManager) {
    const assignments = db
      .prepare(`
        SELECT a.*,
               (SELECT COUNT(*) FROM assignment_submissions s WHERE s.assignment_id = a.id) as submission_count,
               (SELECT COUNT(*) FROM assignment_submissions s WHERE s.assignment_id = a.id AND s.score IS NULL) as pending_grade_count,
               (SELECT COUNT(*) FROM enrollments e WHERE e.class_id = a.class_id) as enrolled_count
        FROM assignments a
        WHERE a.class_id = ?
        ORDER BY a.created_at DESC
      `)
      .all(id);
    return NextResponse.json({ assignments });
  }

  const assignments = db
    .prepare(`
      SELECT a.*,
             s.id as sub_id, s.answer_text, s.attachment_url as sub_attachment_url,
             s.status as sub_status, s.score, s.teacher_feedback, s.submitted_at, s.graded_at
      FROM assignments a
      LEFT JOIN assignment_submissions s ON s.assignment_id = a.id AND s.student_id = ?
      WHERE a.class_id = ? AND a.status != 'draft'
      ORDER BY a.due_at ASC, a.created_at DESC
    `)
    .all(auth.user.id, id);

  return NextResponse.json({ assignments });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const csrfErr = assertSameOrigin(request);
  if (csrfErr) return csrfErr;

  const auth = await requireRoles(['teacher', 'admin']);
  if (auth.response) return auth.response;

  const { id } = await context.params;
  const db = getDb();
  const cls = db.prepare('SELECT id, teacher_id FROM classes WHERE id = ?').get(id) as
    | { id: string; teacher_id: string }
    | undefined;
  if (!cls) return NextResponse.json({ error: 'Kelas tidak ditemukan.' }, { status: 404 });
  if (auth.user.role === 'teacher' && cls.teacher_id !== auth.user.id) {
    return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });
  }

  try {
    const body = await request.json();
    const parsed = createAssignmentSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });

    const asgId = newId('asg');
    const d = parsed.data;
    db.prepare(`
      INSERT INTO assignments (id, class_id, teacher_id, title, instructions, attachment_url, max_score, due_at, allow_late, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      asgId,
      id,
      auth.user.id,
      d.title,
      d.instructions,
      d.attachment_url,
      d.max_score,
      d.due_at || null,
      d.allow_late ? 1 : 0,
      d.status
    );
    logAudit(auth.user.id, 'assignment_created', 'assignment', asgId, request, { class_id: id });
    const created = db.prepare('SELECT * FROM assignments WHERE id = ?').get(asgId);
    return NextResponse.json({ assignment: created }, { status: 201 });
  } catch (err) {
    console.error('Create assignment error:', err);
    return NextResponse.json({ error: 'Gagal membuat tugas.' }, { status: 500 });
  }
}
