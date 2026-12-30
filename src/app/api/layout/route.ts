import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { formatZodError, saveLayoutSchema } from '@/lib/validation';

export async function GET() {
  const auth = await requireUser();
  if (auth.response) return auth.response;

  const db = getDb();
  const row = db
    .prepare('SELECT layout_json FROM dashboard_layouts WHERE user_id = ?')
    .get(auth.user.id) as { layout_json: string } | undefined;

  if (!row) return NextResponse.json({ layout: null });
  try {
    return NextResponse.json({ layout: JSON.parse(row.layout_json) });
  } catch {
    return NextResponse.json({ layout: null });
  }
}

export async function PUT(request: Request) {
  const auth = await requireUser();
  if (auth.response) return auth.response;

  try {
    const body = await request.json();
    const parsed = saveLayoutSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
    }

    const db = getDb();
    db.prepare(`
      INSERT INTO dashboard_layouts (user_id, layout_json, updated_at)
      VALUES (?, ?, datetime('now'))
      ON CONFLICT(user_id) DO UPDATE SET
        layout_json = excluded.layout_json,
        updated_at = datetime('now')
    `).run(auth.user.id, JSON.stringify(parsed.data.layout));

    return NextResponse.json({ ok: true, layout: parsed.data.layout });
  } catch (err) {
    console.error('Layout save error:', err);
    return NextResponse.json({ error: 'Gagal menyimpan tata letak.' }, { status: 500 });
  }
}

export async function DELETE() {
  const auth = await requireUser();
  if (auth.response) return auth.response;

  const db = getDb();
  db.prepare('DELETE FROM dashboard_layouts WHERE user_id = ?').run(auth.user.id);
  return NextResponse.json({ ok: true });
}
