'use client';

import { useEffect, useState } from 'react';
import {
  Calendar,
  Check,
  Database,
  Megaphone,
  Plus,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { AvatarBadge } from './AvatarBadge';
import { ModalDialog } from './ModalDialog';
import { StatusPill } from './StatusPill';
import { FormField, useFormValidationAnnouncer } from './FormField';
import { formatDateTime, formatShortDate } from '@/lib/format';
import type { AnnouncementItem, AvatarTone, UserRole } from '@/lib/types';

interface OverviewPayload {
  counts: {
    admins: number;
    teachers: number;
    students: number;
    activeUsers: number;
    classes: number;
    modules: number;
    assignments: number;
    exams: number;
    liveExams: number;
    attempts: number;
  };
  dbStats: { sizeBytes: number; journalMode: string; tables: number };
  activeTerm: { id: string; name: string; semester: string; start_date: string; end_date: string } | null;
  announcements: AnnouncementItem[];
  auditLogs: Array<{
    id: string;
    action: string;
    target_type: string;
    target_id: string;
    ip_address: string;
    user_name: string | null;
    user_email: string | null;
    created_at: string;
  }>;
}

interface TermRow {
  id: string;
  name: string;
  semester: 'Ganjil' | 'Genap';
  start_date: string;
  end_date: string;
  is_active: number;
}

interface UserRow {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  nisn_nip: string;
  is_active: number;
  avatar_tone: AvatarTone;
  created_at: string;
}

export function AdminPanelClient() {
  useFormValidationAnnouncer();
  const [tab, setTab] = useState<'overview' | 'terms' | 'users' | 'audit'>('overview');
  const [overview, setOverview] = useState<OverviewPayload | null>(null);
  const [terms, setTerms] = useState<TermRow[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [searchQ, setSearchQ] = useState('');
  const [toast, setToast] = useState('');
  const [loading, setLoading] = useState(true);

  // Modals
  const [termOpen, setTermOpen] = useState(false);
  const [termName, setTermName] = useState('');
  const [termSem, setTermSem] = useState<'Ganjil' | 'Genap'>('Genap');
  const [termStart, setTermStart] = useState('2027-01-04');
  const [termEnd, setTermEnd] = useState('2027-06-18');
  const [termActive, setTermActive] = useState(false);

  const [userOpen, setUserOpen] = useState(false);
  const [uName, setUName] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uPass, setUPass] = useState('Sekolah123!');
  const [uRole, setURole] = useState<UserRole>('student');
  const [uNisn, setUNisn] = useState('');

  const [annOpen, setAnnOpen] = useState(false);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annPin, setAnnPin] = useState(true);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? '' : c)), 2500);
  };

  const loadAll = async (q = searchQ) => {
    const [ovRes, tmRes, usRes] = await Promise.all([
      fetch('/api/admin/overview', { cache: 'no-store' }),
      fetch('/api/admin/terms', { cache: 'no-store' }),
      fetch(`/api/admin/users${q ? `?q=${encodeURIComponent(q)}` : ''}`, { cache: 'no-store' }),
    ]);
    if (ovRes.ok) setOverview(await ovRes.json());
    if (tmRes.ok) setTerms((await tmRes.json()).terms || []);
    if (usRes.ok) setUsers((await usRes.json()).users || []);
    setLoading(false);
  };

  useEffect(() => {
    loadAll('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const createTerm = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/terms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: termName,
        semester: termSem,
        start_date: termStart,
        end_date: termEnd,
        is_active: termActive,
      }),
    });
    if (res.ok) {
      setTermOpen(false);
      setTermName('');
      flash('Tahun ajaran ditambahkan.');
      await loadAll();
    }
  };

  const activateTerm = async (id: string) => {
    const res = await fetch('/api/admin/terms', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, is_active: true }),
    });
    if (res.ok) {
      flash('Tahun ajaran aktif diperbarui.');
      await loadAll();
    }
  };

  const createUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: uName,
        email: uEmail,
        password: uPass,
        role: uRole,
        nisn_nip: uNisn,
      }),
    });
    if (res.ok) {
      setUserOpen(false);
      setUName('');
      setUEmail('');
      setUNisn('');
      flash('Akun baru berhasil dibuat.');
      await loadAll();
    }
  };

  const toggleUserActive = async (u: UserRow) => {
    const res = await fetch('/api/admin/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: u.id, is_active: u.is_active === 0 }),
    });
    if (res.ok) {
      flash(u.is_active === 0 ? `${u.name} diaktifkan kembali.` : `${u.name} dinonaktifkan & sesi dicabut.`);
      await loadAll();
    }
  };

  const changeUserRole = async (u: UserRow, role: UserRole) => {
    const res = await fetch('/api/admin/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: u.id, role }),
    });
    if (res.ok) {
      flash(`Peran ${u.name} diperbarui ke ${role}.`);
      await loadAll();
    }
  };

  const createAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/announcements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: annTitle, body: annBody, is_pinned: annPin }),
    });
    if (res.ok) {
      setAnnOpen(false);
      setAnnTitle('');
      setAnnBody('');
      flash('Pengumuman sekolah diterbitkan.');
      await loadAll();
    }
  };

  if (loading || !overview) {
    return (
      <div className="card" style={{ padding: '2rem', textAlign: 'center' }}>
        <p className="muted">Memuat panel manajemen sekolah...</p>
      </div>
    );
  }

  return (
    <div className="stack-lg">
      <header className="page-head" style={{ marginBlockEnd: 0 }}>
        <div>
          <div className="row" style={{ gap: '0.5rem', marginBlockEnd: '0.25rem' }}>
            <StatusPill label="Panel Operator Sekolah" tone="dark" />
            {overview.activeTerm ? (
              <span className="pill pill-teal">{overview.activeTerm.name}</span>
            ) : null}
          </div>
          <h1>Administrasi Sekolah Lentera</h1>
          <p>Kelola tahun ajaran, akun guru &amp; siswa, pengumuman global, kesehatan database, serta log audit keamanan.</p>
        </div>

        <div className="row-wrap">
          <button type="button" className="btn btn-soft" onClick={() => setAnnOpen(true)}>
            <Megaphone size={16} aria-hidden="true" />
            <span>Siarkan Pengumuman</span>
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setUserOpen(true)}>
            <Plus size={16} aria-hidden="true" />
            <span>Tambah Pengguna</span>
          </button>
        </div>
      </header>

      <div className="seg-tabs" role="tablist" aria-label="Menu admin sekolah">
        <button type="button" role="tab" aria-selected={tab === 'overview'} onClick={() => setTab('overview')}>
          <ShieldCheck size={14} style={{ display: 'inline', verticalAlign: '-2px', marginInlineEnd: 6 }} aria-hidden="true" />
          Ringkasan &amp; Sistem
        </button>
        <button type="button" role="tab" aria-selected={tab === 'terms'} onClick={() => setTab('terms')}>
          <Calendar size={14} style={{ display: 'inline', verticalAlign: '-2px', marginInlineEnd: 6 }} aria-hidden="true" />
          Tahun Ajaran
        </button>
        <button type="button" role="tab" aria-selected={tab === 'users'} onClick={() => setTab('users')}>
          <Users size={14} style={{ display: 'inline', verticalAlign: '-2px', marginInlineEnd: 6 }} aria-hidden="true" />
          Pengguna ({users.length})
        </button>
        <button type="button" role="tab" aria-selected={tab === 'audit'} onClick={() => setTab('audit')}>
          <Megaphone size={14} style={{ display: 'inline', verticalAlign: '-2px', marginInlineEnd: 6 }} aria-hidden="true" />
          Pengumuman &amp; Audit
        </button>
      </div>

      {tab === 'overview' ? (
        <div className="stack-lg">
          <div className="grid-kpi">
            <div className="card stack-xs">
              <span className="text-xs muted">Total Siswa Aktif</span>
              <div className="bento-stat-val">{overview.counts.students}</div>
              <span className="text-xs secondary">{overview.counts.teachers} guru · {overview.counts.admins} admin</span>
            </div>
            <div className="card stack-xs">
              <span className="text-xs muted">Kelas &amp; Modul</span>
              <div className="bento-stat-val">
                {overview.counts.classes} / {overview.counts.modules}
              </div>
              <span className="text-xs secondary">{overview.counts.assignments} tugas aktif</span>
            </div>
            <div className="card stack-xs">
              <span className="text-xs muted">Paket &amp; Sesi Ujian</span>
              <div className="bento-stat-val">
                {overview.counts.exams} / {overview.counts.attempts}
              </div>
              <span className="text-xs secondary">{overview.counts.liveExams} sedang berlangsung</span>
            </div>
            <div className="card-dark stack-xs">
              <span className="row text-xs muted" style={{ gap: '0.35rem' }}>
                <Database size={13} color="var(--accent-sky)" aria-hidden="true" />
                Kesehatan Database
              </span>
              <div className="bento-stat-val" style={{ color: 'var(--accent-sky)' }}>
                {overview.dbStats.tables} tabel
              </div>
              <span className="text-xs muted mono">
                Mode: {overview.dbStats.journalMode.toUpperCase()} · {Math.round(overview.dbStats.sizeBytes / 1024)} KB
              </span>
            </div>
          </div>

          <section className="card stack">
            <h2 style={{ fontSize: '1.2rem' }}>Arsitektur Keamanan &amp; Performa Aktif</h2>
            <div className="grid-cards">
              <div className="card-subtle stack-xs">
                <strong>Konkurensi Submit Massal</strong>
                <p className="text-xs secondary">
                  SQLite WAL + <code>BEGIN IMMEDIATE</code> retry backoff, batch autosave, cache TTL 3 detik untuk heartbeat <code>/sync</code>, dan submit idempoten atomik.
                </p>
              </div>
              <div className="card-subtle stack-xs">
                <strong>Perlindungan Akun &amp; Sesi</strong>
                <p className="text-xs secondary">
                  Bcrypt constant-time, pencabutan sesi instan via <code>token_version</code>, rate limit aman untuk Wi-Fi sekolah (per-email + per-IP), serta header CSP &amp; CSRF.
                </p>
              </div>
              <div className="card-subtle stack-xs">
                <strong>Integritas Data &amp; Audit</strong>
                <p className="text-xs secondary">
                  Semua mutasi penting tercatat di <code>audit_logs</code>. Ekspor CSV menetralisir formula injection Excel/Sheets.
                </p>
              </div>
            </div>
          </section>
        </div>
      ) : null}

      {tab === 'terms' ? (
        <section className="card stack">
          <div className="between" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
            <h2 style={{ fontSize: '1.2rem' }}>Daftar Tahun Ajaran &amp; Semester</h2>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setTermOpen(true)}>
              <Plus size={14} aria-hidden="true" />
              <span>Tambah Periode</span>
            </button>
          </div>
          <div className="table-wrapper" tabIndex={0} role="region" aria-label="Tahun ajaran">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Nama Periode</th>
                  <th>Semester</th>
                  <th>Rentang Tanggal</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {terms.map((t) => (
                  <tr key={t.id}>
                    <th>{t.name}</th>
                    <td data-label="Semester">{t.semester}</td>
                    <td data-label="Rentang" className="mono text-xs">
                      {formatShortDate(t.start_date)} – {formatShortDate(t.end_date)}
                    </td>
                    <td data-label="Status">
                      <StatusPill label={t.is_active ? 'Aktif' : 'Arsip'} tone={t.is_active ? 'teal' : 'muted'} />
                    </td>
                    <td data-label="Aksi">
                      {t.is_active ? (
                        <span className="text-xs muted">Sedang berjalan</span>
                      ) : (
                        <button type="button" className="btn btn-soft btn-sm" onClick={() => activateTerm(t.id)}>
                          Aktifkan
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {tab === 'users' ? (
        <section className="card stack">
          <div className="between" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
            <div className="row" style={{ gap: '0.5rem', flex: '1 1 260px', maxInlineSize: '380px' }}>
              <input
                className="input"
                type="search"
                placeholder="Cari nama, email, atau NISN/NIP..."
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadAll(searchQ)}
              />
              <button type="button" className="btn btn-soft" onClick={() => loadAll(searchQ)}>
                <Search size={15} aria-hidden="true" />
              </button>
            </div>
            <span className="text-xs muted">Mengubah peran atau status otomatis mencabut sesi login lama pengguna.</span>
          </div>

          <div className="table-wrapper" tabIndex={0} role="region" aria-label="Daftar pengguna">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Pengguna</th>
                  <th>NISN / NIP</th>
                  <th>Peran</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <th>
                      <span className="row" style={{ gap: '0.55rem' }}>
                        <AvatarBadge name={u.name} tone={u.avatar_tone} size="sm" />
                        <span>
                          <div>{u.name}</div>
                          <div className="text-xs muted" style={{ fontWeight: 400 }}>{u.email}</div>
                        </span>
                      </span>
                    </th>
                    <td data-label="NISN/NIP" className="mono text-xs">{u.nisn_nip || '-'}</td>
                    <td data-label="Peran">
                      <select
                        className="select"
                        style={{ minBlockSize: 34, paddingBlock: 4, inlineSize: 'auto' }}
                        value={u.role}
                        onChange={(e) => changeUserRole(u, e.target.value as UserRole)}
                      >
                        <option value="student">Siswa</option>
                        <option value="teacher">Guru</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>
                    <td data-label="Status">
                      <StatusPill label={u.is_active ? 'Aktif' : 'Nonaktif'} tone={u.is_active ? 'teal' : 'rust'} />
                    </td>
                    <td data-label="Aksi">
                      <button
                        type="button"
                        className={`btn btn-sm ${u.is_active ? 'btn-soft' : 'btn-primary'}`}
                        onClick={() => toggleUserActive(u)}
                      >
                        <UserCheck size={14} aria-hidden="true" />
                        <span>{u.is_active ? 'Nonaktifkan' : 'Aktifkan'}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {tab === 'audit' ? (
        <div className="grid-two-aside">
          <section className="card stack">
            <h2 style={{ fontSize: '1.15rem' }}>Log Audit Keamanan Terbaru</h2>
            <div className="table-wrapper" tabIndex={0} role="region" aria-label="Log audit">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Waktu</th>
                    <th>Aksi</th>
                    <th>Pengguna</th>
                    <th>IP</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.auditLogs.map((l) => (
                    <tr key={l.id}>
                      <th className="mono text-xs">{formatDateTime(l.created_at)}</th>
                      <td data-label="Aksi" className="mono text-xs">{l.action}</td>
                      <td data-label="Pengguna" className="text-xs secondary">{l.user_name || l.target_id || 'Sistem'}</td>
                      <td data-label="IP" className="mono text-xs muted">{l.ip_address}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <aside className="card stack">
            <div className="between">
              <h2 style={{ fontSize: '1.1rem' }}>Pengumuman Sekolah</h2>
              <button type="button" className="btn btn-sm btn-primary" onClick={() => setAnnOpen(true)}>
                <Plus size={13} aria-hidden="true" />
                <span>Baru</span>
              </button>
            </div>
            <div className="stack-sm">
              {overview.announcements.map((a) => (
                <div key={a.id} className="card-subtle stack-xs">
                  <div className="between">
                    <strong className="text-sm">{a.title}</strong>
                    {a.is_pinned ? <StatusPill label="Disematkan" tone="amber" /> : null}
                  </div>
                  <p className="text-xs secondary">{a.body}</p>
                  <span className="text-xs muted">{formatDateTime(a.created_at)}</span>
                </div>
              ))}
            </div>
          </aside>
        </div>
      ) : null}

      <ModalDialog open={termOpen} title="Tambah Tahun Ajaran" onClose={() => setTermOpen(false)}>
        <form onSubmit={createTerm} className="dialog-body">
          <FormField label="Nama Tahun Ajaran" errorText="Wajib diisi.">
            {(props) => (
              <input {...props} className="input" required autoFocus value={termName} onChange={(e) => setTermName(e.target.value)} placeholder="Tahun Ajaran 2027/2028 — Ganjil" />
            )}
          </FormField>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.6rem' }}>
            <div className="field">
              <label htmlFor="tm-sem">Semester</label>
              <select id="tm-sem" className="select" value={termSem} onChange={(e) => setTermSem(e.target.value as 'Ganjil' | 'Genap')}>
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="tm-start">Mulai</label>
              <input id="tm-start" type="date" className="input" value={termStart} onChange={(e) => setTermStart(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="tm-end">Selesai</label>
              <input id="tm-end" type="date" className="input" value={termEnd} onChange={(e) => setTermEnd(e.target.value)} />
            </div>
          </div>
          <label className="row text-sm">
            <input type="checkbox" checked={termActive} onChange={(e) => setTermActive(e.target.checked)} />
            <span>Jadikan sebagai periode aktif sekarang</span>
          </label>
          <div className="dialog-foot" style={{ margin: '0 -1.4rem -1.35rem' }}>
            <button type="button" className="btn btn-soft" onClick={() => setTermOpen(false)}>Batal</button>
            <button type="submit" className="btn btn-primary">Simpan</button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog open={userOpen} title="Tambah Akun Pengguna" onClose={() => setUserOpen(false)}>
        <form onSubmit={createUser} className="dialog-body">
          <FormField label="Nama Lengkap" errorText="Minimal 2 karakter.">
            {(props) => <input {...props} className="input" required autoFocus value={uName} onChange={(e) => setUName(e.target.value)} />}
          </FormField>
          <FormField label="Email" errorText="Format email tidak valid.">
            {(props) => <input {...props} type="email" className="input" required value={uEmail} onChange={(e) => setUEmail(e.target.value)} />}
          </FormField>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
            <div className="field">
              <label htmlFor="u-role">Peran</label>
              <select id="u-role" className="select" value={uRole} onChange={(e) => setURole(e.target.value as UserRole)}>
                <option value="student">Siswa</option>
                <option value="teacher">Guru</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="u-nisn">NISN / NIP</label>
              <input id="u-nisn" className="input mono" value={uNisn} onChange={(e) => setUNisn(e.target.value)} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="u-pass">Kata Sandi Awal</label>
            <input id="u-pass" className="input mono" required minLength={8} value={uPass} onChange={(e) => setUPass(e.target.value)} />
          </div>
          <div className="dialog-foot" style={{ margin: '0 -1.4rem -1.35rem' }}>
            <button type="button" className="btn btn-soft" onClick={() => setUserOpen(false)}>Batal</button>
            <button type="submit" className="btn btn-primary">Buat Akun</button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog open={annOpen} title="Siarkan Pengumuman Sekolah" onClose={() => setAnnOpen(false)}>
        <form onSubmit={createAnnouncement} className="dialog-body">
          <FormField label="Judul Pengumuman" errorText="Minimal 3 karakter.">
            {(props) => <input {...props} className="input" required autoFocus value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} />}
          </FormField>
          <div className="field">
            <label htmlFor="ann-b">Isi Pengumuman</label>
            <textarea id="ann-b" className="textarea" required minLength={5} value={annBody} onChange={(e) => setAnnBody(e.target.value)} />
          </div>
          <label className="row text-sm">
            <input type="checkbox" checked={annPin} onChange={(e) => setAnnPin(e.target.checked)} />
            <span>Sematkan di bagian atas beranda semua pengguna</span>
          </label>
          <div className="dialog-foot" style={{ margin: '0 -1.4rem -1.35rem' }}>
            <button type="button" className="btn btn-soft" onClick={() => setAnnOpen(false)}>Batal</button>
            <button type="submit" className="btn btn-primary">Terbitkan</button>
          </div>
        </form>
      </ModalDialog>

      {toast ? (
        <div className="toast" role="status">
          <Check size={16} color="var(--accent-sky)" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      ) : null}
    </div>
  );
}
