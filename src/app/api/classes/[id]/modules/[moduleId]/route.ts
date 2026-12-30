import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { formatZodError, updateModuleSchema } from '@/lib/validation';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; moduleId: string }> }
) {
  const auth = await requireRole('teacher');
  if (auth.response) return auth.response;

  const { id, moduleId } = await context.params;
  const db = getDb();
  const existing = db
    .prepare(`
      SELECT m.* FROM modules m
      JOIN classes c ON c.id = m.class_id
      WHERE m.id = ? AND m.class_id = ? AND c.teacher_id = ?
    `)
    .get(moduleId, id, auth.user.id) as Record<string, unknown> | undefined;

  if (!existing) {
    return NextResponse.json({ error: 'Materi tidak ditemukan.' }, { status: 404 });
  }

  try {
    const body = await request.json();
    const parsed = updateModuleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
    }
    const d = parsed.data;
    db.prepare(`
      UPDATE modules
      SET title = ?, summary = ?, content = ?, resource_url = ?, estimated_minutes = ?, order_index = ?, published = ?
      WHERE id = ?
    `).run(
      d.title ?? existing.title,
      d.summary ?? existing.summary,
      d.content ?? existing.content,
      d.resource_url ?? existing.resource_url,
      d.estimated_minutes ?? existing.estimated_minutes,
      d.order_index ?? existing.order_index,
      d.published === undefined ? existing.published : d.published ? 1 : 0,
      moduleId
    );
    const updated = db.prepare('SELECT * FROM modules WHERE id = ?').get(moduleId);
    return NextResponse.json({ module: updated });
  } catch (err) {
    console.error('Update module error:', err);
    return NextResponse.json({ error: 'Gagal memperbarui materi.' }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; moduleId: string }> }
) {
  const auth = await requireRole('teacher');
  if (auth.response) return auth.response;

  const { id, moduleId } = await context.params;
  const db = getDb();
  const existing = db
    .prepare(`
      SELECT m.id FROM modules m
      JOIN classes c ON c.id = m.class_id
      WHERE m.id = ? AND m.class_id = ? AND c.teacher_id = ?
    `)
    .get(moduleId, id, auth.user.id);

  if (!existing) {
    return NextResponse.json({ error: 'Materi tidak ditemukan.' }, { status: 404 });
  }

  db.prepare('DELETE FROM modules WHERE id = ?').run(moduleId);
  return NextResponse.json({ ok: true });
}
