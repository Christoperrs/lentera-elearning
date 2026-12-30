export function getInitials(name: string): string {
  const cleaned = name.replace(/^(Ibu|Pak|Dr\.|Prof\.)\s+/i, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'LN';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function formatShortDate(value: string | null | undefined): string {
  if (!value) return 'Belum dijadwalkan';
  const normalized = value.includes('T') ? value : `${value.replace(' ', 'T')}Z`;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '-';
  const normalized = value.includes('T') ? value : `${value.replace(' ', 'T')}Z`;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatTimeOnly(value: string | null | undefined): string {
  if (!value) return '-';
  const normalized = value.includes('T') ? value : `${value.replace(' ', 'T')}Z`;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  return `${pad(mins)}:${pad(secs)}`;
}

export function examStatusLabel(status: string): { label: string; tone: 'teal' | 'amber' | 'rust' | 'blue' | 'muted' } {
  switch (status) {
    case 'live':
      return { label: 'Berlangsung', tone: 'blue' };
    case 'scheduled':
      return { label: 'Terjadwal', tone: 'amber' };
    case 'closed':
      return { label: 'Selesai', tone: 'teal' };
    default:
      return { label: 'Draf', tone: 'muted' };
  }
}

export function attemptStatusLabel(status: string): { label: string; tone: 'teal' | 'amber' | 'rust' | 'blue' | 'muted' } {
  switch (status) {
    case 'graded':
      return { label: 'Dinilai', tone: 'teal' };
    case 'submitted':
      return { label: 'Menunggu Koreksi', tone: 'amber' };
    case 'in_progress':
      return { label: 'Mengerjakan', tone: 'blue' };
    default:
      return { label: status, tone: 'muted' };
  }
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'lentera';
}
