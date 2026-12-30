import { NextResponse } from 'next/server';
import { getDb, newId } from './db';

export function getClientIp(request: Request): string {
  const fwd = request.headers.get('x-forwarded-for');
  if (fwd) {
    return fwd.split(',')[0].trim().slice(0, 64) || 'unknown';
  }
  const realIp = request.headers.get('x-real-ip');
  if (realIp) return realIp.trim().slice(0, 64);
  return 'local';
}

/**
 * CSRF defense: for mutating requests, if an Origin header is present,
 * ensure its host matches the request Host header.
 */
export function assertSameOrigin(request: Request): NextResponse | null {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return null;

  const origin = request.headers.get('origin');
  if (!origin) return null; // Non-browser clients (curl/tests/server-to-server)

  const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
  if (!host) return null;

  try {
    const originHost = new URL(origin).host;
    if (originHost !== host) {
      return NextResponse.json({ error: 'Permintaan lintas domain (CSRF) ditolak.' }, { status: 403 });
    }
  } catch {
    return NextResponse.json({ error: 'Header Origin tidak valid.' }, { status: 403 });
  }
  return null;
}

/**
 * Neutralizes spreadsheet formula injection (Excel/Google Sheets)
 * by prefixing cells beginning with =, +, -, @, tab, or CR with a single quote.
 */
export function csvSafeCell(value: unknown): string {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function logAudit(
  userId: string | null,
  action: string,
  targetType = '',
  targetId = '',
  request?: Request,
  metadata: Record<string, unknown> = {}
): void {
  try {
    const db = getDb();
    const ip = request ? getClientIp(request) : 'system';
    db.prepare(`
      INSERT INTO audit_logs (id, user_id, action, target_type, target_id, ip_address, metadata_json)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(newId('aud'), userId, action, targetType, targetId, ip, JSON.stringify(metadata));
  } catch {
    // Non-blocking audit logging
  }
}
