import { NextResponse } from 'next/server';
import { getDb, newId, runImmediateTx } from '@/lib/db';
import { invalidateCache } from '@/lib/cache';
import { requireRole } from '@/lib/auth';
import { assertSameOrigin, logAudit } from '@/lib/security';
import { createTermSchema, formatZodError, updateTermSchema } from '@/lib/validation';

export async function GET() {
  const auth = await requireRole('admin');
  if (auth.response) return auth.response;

  const db = getDb();
  const terms = db.prepare('SELECT * FROM academic_terms ORDER BY is_active DESC, start_date DESC').all();
  return NextResponse.json({ terms });
}

export async function POST(request: Request) {
  const csrfErr = assertSameOrigin(request);
  if (csrfErr) return csrfErr;

  const auth = await requireRole('admin');
  if (auth.response) return auth.response;

  try {
    const body = await request.json();
    const parsed = createTermSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });

    const db = getDb();
    const termId = newId('term');
    runImmediateTx(db, () => {
      if (parsed.data.is_active) {
        db.prepare('UPDATE academic_terms SET is_active = 0').run();
      }
      db.prepare(`
        INSERT INTO academic_terms (id, name, semester, start_date, end_date, is_active)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        termId,
        parsed.data.name,
        parsed.data.semester,
        parsed.data.start_date,
        parsed.data.end_date,
        parsed.data.is_active ? 1 : 0
      );
    });
    invalidateCache('term:active');
    logAudit(auth.user.id, 'term_created', 'academic_term', termId, request, { name: parsed.data.name });
    const term = db.prepare('SELECT * FROM academic_terms WHERE id = ?').get(termId);
    return NextResponse.json({ term }, { status: 201 });
  } catch (err) {
    console.error('Create term error:', err);
    return NextResponse.json({ error: 'Gagal membuat tahun ajaran.' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const csrfErr = assertSameOrigin(request);
  if (csrfErr) return csrfErr;

  const auth = await requireRole('admin');
  if (auth.response) return auth.response;

  try {
    const body = await request.json();
    const parsed = updateTermSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });

    const db = getDb();
    runImmediateTx(db, () => {
      if (parsed.data.is_active) {
        db.prepare('UPDATE academic_terms SET is_active = 0').run();
        db.prepare('UPDATE academic_terms SET is_active = 1 WHERE id = ?').run(parsed.data.id);
      }
      if (parsed.data.name) {
        db.prepare('UPDATE academic_terms SET name = ? WHERE id = ?').run(parsed.data.name, parsed.data.id);
      }
    });
    invalidateCache('term:active');
    logAudit(auth.user.id, 'term_updated', 'academic_term', parsed.data.id, request, {
      is_active: parsed.data.is_active,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Update term error:', err);
    return NextResponse.json({ error: 'Gagal memperbarui tahun ajaran.' }, { status: 500 });
  }
}
