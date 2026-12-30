import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireRoles } from '@/lib/auth';

export async function GET(_request: Request, context: { params: Promise<{ assignmentId: string }> }) {
  const auth = await requireRoles(['teacher', 'admin']);
  if (auth.response) return auth.response;

  const { assignmentId } = await context.params;
  const db = getDb();
  const asg = db
    .prepare('SELECT a.*, c.teacher_id FROM assignments a JOIN classes c ON c.id = a.class_id WHERE a.id = ?')
    .get(assignmentId) as Record<string, unknown> | undefined;
  if (!asg) return NextResponse.json({ error: 'Tugas tidak ditemukan.' }, { status: 404 });
  if (auth.user.role === 'teacher' && asg.teacher_id !== auth.user.id) {
    return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });
  }

  const submissions = db
    .prepare(`
      SELECT s.*, u.name as student_name, u.email as student_email, u.avatar_tone, u.nisn_nip
      FROM assignment_submissions s
      JOIN users u ON u.id = s.student_id
      WHERE s.assignment_id = ?
      ORDER BY (CASE WHEN s.score IS NULL THEN 0 ELSE 1 END), s.submitted_at DESC
    `)
    .all(assignmentId);

  return NextResponse.json({ assignment: asg, submissions });
}
