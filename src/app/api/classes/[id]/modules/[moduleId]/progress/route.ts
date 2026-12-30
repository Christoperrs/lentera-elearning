import { NextResponse } from 'next/server';
import { getDb, newId } from '@/lib/db';
import { requireRole } from '@/lib/auth';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; moduleId: string }> }
) {
  const auth = await requireRole('student');
  if (auth.response) return auth.response;

  const { id, moduleId } = await context.params;
  const db = getDb();

  const enrolled = db
    .prepare('SELECT id FROM enrollments WHERE class_id = ? AND student_id = ?')
    .get(id, auth.user.id);
  if (!enrolled) {
    return NextResponse.json({ error: 'Anda belum terdaftar di kelas ini.' }, { status: 403 });
  }

  const mod = db
    .prepare('SELECT id FROM modules WHERE id = ? AND class_id = ? AND published = 1')
    .get(moduleId, id);
  if (!mod) {
    return NextResponse.json({ error: 'Materi tidak ditemukan.' }, { status: 404 });
  }

  let completed = true;
  try {
    const body = await request.json();
    if (typeof body.completed === 'boolean') completed = body.completed;
  } catch {
    const existing = db
      .prepare('SELECT completed FROM module_progress WHERE module_id = ? AND student_id = ?')
      .get(moduleId, auth.user.id) as { completed: number } | undefined;
    completed = existing ? existing.completed === 0 : true;
  }

  db.prepare(`
    INSERT INTO module_progress (id, module_id, student_id, completed, completed_at)
    VALUES (?, ?, ?, ?, CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END)
    ON CONFLICT(module_id, student_id) DO UPDATE SET
      completed = excluded.completed,
      completed_at = excluded.completed_at
  `).run(newId('mp'), moduleId, auth.user.id, completed ? 1 : 0, completed ? 1 : 0);

  return NextResponse.json({ moduleId, completed });
}
