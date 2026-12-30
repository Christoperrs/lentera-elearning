import { NextResponse } from 'next/server';
import { getDb, newId } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { createModuleSchema, formatZodError } from '@/lib/validation';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole('teacher');
  if (auth.response) return auth.response;

  const { id } = await context.params;
  const db = getDb();
  const cls = db.prepare('SELECT id FROM classes WHERE id = ? AND teacher_id = ?').get(id, auth.user.id);
  if (!cls) {
    return NextResponse.json({ error: 'Kelas tidak ditemukan.' }, { status: 404 });
  }

  try {
    const body = await request.json();
    const parsed = createModuleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
    }

    const maxOrderRow = db
      .prepare('SELECT COALESCE(MAX(order_index), 0) as max_idx FROM modules WHERE class_id = ?')
      .get(id) as { max_idx: number };

    const moduleId = newId('mod');
    const orderIdx = parsed.data.order_index ?? maxOrderRow.max_idx + 1;

    db.prepare(`
      INSERT INTO modules (id, class_id, title, summary, content, resource_url, estimated_minutes, order_index, published)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      moduleId,
      id,
      parsed.data.title,
      parsed.data.summary,
      parsed.data.content,
      parsed.data.resource_url,
      parsed.data.estimated_minutes,
      orderIdx,
      parsed.data.published ? 1 : 0
    );

    const created = db.prepare('SELECT * FROM modules WHERE id = ?').get(moduleId);
    return NextResponse.json({ module: created }, { status: 201 });
  } catch (err) {
    console.error('Create module error:', err);
    return NextResponse.json({ error: 'Gagal menambahkan materi.' }, { status: 500 });
  }
}
