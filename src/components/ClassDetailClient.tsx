'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CalendarCheck,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  MessageSquare,
  Pencil,
  Plus,
  Trash2,
  Users,
  Video,
} from 'lucide-react';
import { AvatarBadge } from './AvatarBadge';
import { ModalDialog } from './ModalDialog';
import { StatusPill } from './StatusPill';
import { FormField, useFormValidationAnnouncer } from './FormField';
import { AssignmentsTab, AttendanceTab, ClassReportTab, ForumTab } from './ClassExtrasTabs';
import { examStatusLabel, formatDateTime } from '@/lib/format';
import type { AvatarTone, UserRole } from '@/lib/types';

interface ModuleItem {
  id: string;
  title: string;
  summary: string;
  content: string;
  resource_url: string;
  estimated_minutes: number;
  order_index: number;
  published: number;
  completed?: number;
  completed_count?: number;
}

interface StudentItem {
  id: string;
  name: string;
  email: string;
  avatar_tone: AvatarTone;
  completed_modules: number;
  avg_score: number | null;
}

interface ExamItem {
  id: string;
  title: string;
  status: string;
  duration_minutes: number;
  question_count: number;
  submitted_count?: number;
  scheduled_at: string | null;
  attempt_id?: string | null;
  attempt_status?: string | null;
  total_score?: number;
  max_score?: number;
}

interface ClassDetailPayload {
  class: {
    id: string;
    name: string;
    subject: string;
    grade_level: string;
    description: string;
    join_code: string;
    accent_tone: AvatarTone;
    teacher_name: string;
    meeting_schedule?: string;
    virtual_room_url?: string;
  };
  modules: ModuleItem[];
  students: StudentItem[];
  exams: ExamItem[];
}

export function ClassDetailClient({ classId, role }: { classId: string; role: UserRole }) {
  useFormValidationAnnouncer();
  const [data, setData] = useState<ClassDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'modules' | 'assignments' | 'attendance' | 'forum' | 'exams' | 'students'>('modules');
  const [activeModId, setActiveModId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Module modal state (teacher)
  const [modModalOpen, setModModalOpen] = useState(false);
  const [editingMod, setEditingMod] = useState<ModuleItem | null>(null);
  const [modTitle, setModTitle] = useState('');
  const [modSummary, setModSummary] = useState('');
  const [modContent, setModContent] = useState('');
  const [modUrl, setModUrl] = useState('');
  const [modMinutes, setModMinutes] = useState(15);
  const [modPublished, setModPublished] = useState(true);
  const [savingMod, setSavingMod] = useState(false);
  const [togglingId, setTogglingId] = useState('');

  const load = async () => {
    try {
      const res = await fetch(`/api/classes/${classId}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Gagal memuat kelas.');
        return;
      }
      setData(json);
      if (json.modules?.length && !activeModId) {
        setActiveModId(json.modules[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId]);

  const openNewModule = () => {
    setEditingMod(null);
    setModTitle('');
    setModSummary('');
    setModContent('');
    setModUrl('');
    setModMinutes(15);
    setModPublished(true);
    setModModalOpen(true);
  };

  const openEditModule = (mod: ModuleItem) => {
    setEditingMod(mod);
    setModTitle(mod.title);
    setModSummary(mod.summary);
    setModContent(mod.content);
    setModUrl(mod.resource_url);
    setModMinutes(mod.estimated_minutes);
    setModPublished(Boolean(mod.published));
    setModModalOpen(true);
  };

  const saveModule = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMod(true);
    try {
      const payload = {
        title: modTitle,
        summary: modSummary,
        content: modContent,
        resource_url: modUrl,
        estimated_minutes: modMinutes,
        published: modPublished,
      };
      const url = editingMod
        ? `/api/classes/${classId}/modules/${editingMod.id}`
        : `/api/classes/${classId}/modules`;
      const method = editingMod ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (res.ok) {
        setModModalOpen(false);
        await load();
        if (json.module?.id) setActiveModId(json.module.id);
      }
    } finally {
      setSavingMod(false);
    }
  };

  const deleteModule = async (modId: string) => {
    if (!confirm('Hapus materi pembelajaran ini?')) return;
    await fetch(`/api/classes/${classId}/modules/${modId}`, { method: 'DELETE' });
    setActiveModId(null);
    await load();
  };

  const toggleProgress = async (mod: ModuleItem) => {
    setTogglingId(mod.id);
    const next = !mod.completed;
    try {
      const res = await fetch(`/api/classes/${classId}/modules/${mod.id}/progress`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ completed: next }),
      });
      if (res.ok) await load();
    } finally {
      setTogglingId('');
    }
  };

  const copyCode = async () => {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(data.class.join_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  if (loading) {
    return (
      <div className="card" style={{ padding: '2rem', textAlign: 'center' }}>
        <p className="muted">Memuat detail kelas...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="stack">
        <Link href="/classes" className="btn btn-soft btn-sm" style={{ inlineSize: 'fit-content' }}>
          <ArrowLeft size={15} aria-hidden="true" />
          <span>Kembali ke Kelas</span>
        </Link>
        <div className="alert alert-rust">{error || 'Kelas tidak ditemukan.'}</div>
      </div>
    );
  }

  const activeModule = data.modules.find((m) => m.id === activeModId) || data.modules[0] || null;
  const completedCount =
    role === 'student' ? data.modules.filter((m) => Boolean(m.completed)).length : 0;
  const studentPct =
    role === 'student' && data.modules.length > 0
      ? Math.round((completedCount / data.modules.length) * 100)
      : 0;

  return (
    <div className="stack-lg">
      <div className="stack-sm">
        <Link href="/classes" className="row text-sm secondary" style={{ inlineSize: 'fit-content' }}>
          <ArrowLeft size={15} aria-hidden="true" />
          <span>Semua Kelas</span>
        </Link>

        <header className="card" style={{ padding: '1.6rem' }}>
          <div className="between" style={{ flexWrap: 'wrap', gap: '1rem', alignItems: 'flex-start' }}>
            <div className="stack-xs" style={{ maxInlineSize: '65ch' }}>
              <div className="row-wrap" style={{ gap: '0.5rem' }}>
                <StatusPill label={data.class.subject} tone={data.class.accent_tone} />
                <span className="pill pill-muted mono">{data.class.grade_level}</span>
                <button type="button" className="pill mono" onClick={copyCode} title="Salin kode gabung">
                  {copied ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
                  <span>Kode: {data.class.join_code}</span>
                </button>
              </div>
              <h1 style={{ fontSize: 'clamp(1.5rem, 2.6vw, 2.1rem)' }}>{data.class.name}</h1>
              <p className="secondary text-sm">{data.class.description}</p>
              {data.class.meeting_schedule || data.class.virtual_room_url ? (
                <div className="row-wrap text-xs" style={{ marginBlockStart: '0.25rem', gap: '0.65rem' }}>
                  {data.class.meeting_schedule ? (
                    <span className="pill pill-blue">
                      <Clock size={12} aria-hidden="true" />
                      <span>Jadwal: {data.class.meeting_schedule}</span>
                    </span>
                  ) : null}
                  {data.class.virtual_room_url ? (
                    <a
                      href={data.class.virtual_room_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="pill pill-teal"
                    >
                      <Video size={12} aria-hidden="true" />
                      <span>Ruang Kelas Virtual</span>
                    </a>
                  ) : null}
                </div>
              ) : null}
            </div>

            {role === 'student' ? (
              <div className="card-subtle stack-xs" style={{ minInlineSize: '210px' }}>
                <div className="between text-xs">
                  <span className="secondary">Progres Belajar</span>
                  <strong className="mono">{studentPct}%</strong>
                </div>
                <div className="meter">
                  <i style={{ width: `${studentPct}%` }} />
                </div>
                <span className="text-xs muted">
                  {completedCount} dari {data.modules.length} modul selesai
                </span>
              </div>
            ) : (
              <div className="row-wrap">
                <button type="button" className="btn btn-primary" onClick={openNewModule}>
                  <Plus size={16} aria-hidden="true" />
                  <span>Tambah Materi</span>
                </button>
                <Link href="/exams" className="btn">
                  <FileText size={16} aria-hidden="true" />
                  <span>Kelola Ujian</span>
                </Link>
              </div>
            )}
          </div>

          <div style={{ marginBlockStart: '1.25rem' }}>
            <div className="seg-tabs" role="tablist" aria-label="Tab kelas">
              <button type="button" role="tab" aria-selected={tab === 'modules'} onClick={() => setTab('modules')}>
                <BookOpen size={14} style={{ display: 'inline', verticalAlign: '-2px', marginInlineEnd: 6 }} aria-hidden="true" />
                Materi ({data.modules.length})
              </button>
              <button type="button" role="tab" aria-selected={tab === 'assignments'} onClick={() => setTab('assignments')}>
                <ClipboardList size={14} style={{ display: 'inline', verticalAlign: '-2px', marginInlineEnd: 6 }} aria-hidden="true" />
                Tugas &amp; PR
              </button>
              <button type="button" role="tab" aria-selected={tab === 'attendance'} onClick={() => setTab('attendance')}>
                <CalendarCheck size={14} style={{ display: 'inline', verticalAlign: '-2px', marginInlineEnd: 6 }} aria-hidden="true" />
                Presensi
              </button>
              <button type="button" role="tab" aria-selected={tab === 'forum'} onClick={() => setTab('forum')}>
                <MessageSquare size={14} style={{ display: 'inline', verticalAlign: '-2px', marginInlineEnd: 6 }} aria-hidden="true" />
                Diskusi &amp; Info
              </button>
              <button type="button" role="tab" aria-selected={tab === 'exams'} onClick={() => setTab('exams')}>
                <FileText size={14} style={{ display: 'inline', verticalAlign: '-2px', marginInlineEnd: 6 }} aria-hidden="true" />
                Ujian ({data.exams.length})
              </button>
              {role === 'teacher' || role === 'admin' ? (
                <button type="button" role="tab" aria-selected={tab === 'students'} onClick={() => setTab('students')}>
                  <Users size={14} style={{ display: 'inline', verticalAlign: '-2px', marginInlineEnd: 6 }} aria-hidden="true" />
                  Siswa &amp; Rapor ({data.students.length})
                </button>
              ) : null}
            </div>
          </div>
        </header>
      </div>

      {/* TAB: MODULES */}
      {tab === 'modules' ? (
        data.modules.length === 0 ? (
          <div className="card" style={{ padding: '2rem', textAlign: 'center' }}>
            <p className="muted">Belum ada materi di kelas ini.</p>
          </div>
        ) : (
          <div className="grid-lesson">
            <aside className="card stack-xs" style={{ padding: '0.9rem' }}>
              <div className="text-xs muted" style={{ padding: '0.3rem 0.5rem', fontWeight: 700, textTransform: 'uppercase' }}>
                Daftar Modul
              </div>
              {data.modules.map((mod, idx) => {
                const isSelected = activeModule?.id === mod.id;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    className="module-nav-btn"
                    aria-current={isSelected ? 'true' : undefined}
                    onClick={() => setActiveModId(mod.id)}
                  >
                    <span
                      className="mono text-xs"
                      style={{
                        inlineSize: 24,
                        blockSize: 24,
                        borderRadius: 99,
                        display: 'grid',
                        placeItems: 'center',
                        flexShrink: 0,
                        background:
                          role === 'student' && mod.completed
                            ? 'var(--accent-teal)'
                            : isSelected
                            ? 'rgba(255,255,255,0.16)'
                            : 'var(--bg-subtle)',
                        color:
                          role === 'student' && mod.completed
                            ? '#fff'
                            : isSelected
                            ? '#fff'
                            : 'var(--ink-secondary)',
                      }}
                    >
                      {role === 'student' && mod.completed ? <Check size={13} aria-hidden="true" /> : idx + 1}
                    </span>
                    <div style={{ minInlineSize: 0 }}>
                      <div className="text-sm" style={{ fontWeight: 600 }}>
                        {mod.title}
                      </div>
                      <div
                        className="text-xs"
                        style={{ color: isSelected ? 'var(--ink-on-dark-muted)' : 'var(--ink-muted)' }}
                      >
                        {mod.estimated_minutes} mnt
                        {role === 'teacher' ? ` · ${mod.completed_count || 0}/${data.students.length} selesai` : ''}
                        {role === 'teacher' && !mod.published ? ' · Draf' : ''}
                      </div>
                    </div>
                  </button>
                );
              })}
            </aside>

            {activeModule ? (
              <article className="card stack-lg" style={{ padding: 'clamp(1.25rem, 3vw, 2.2rem)' }}>
                <div className="between" style={{ flexWrap: 'wrap', gap: '0.75rem', alignItems: 'flex-start' }}>
                  <div className="stack-xs">
                    <div className="row-wrap" style={{ gap: '0.5rem' }}>
                      <span className="pill pill-muted">
                        <Clock size={12} aria-hidden="true" />
                        {activeModule.estimated_minutes} menit baca
                      </span>
                      {role === 'teacher' ? (
                        <StatusPill
                          label={activeModule.published ? 'Terbit' : 'Draf'}
                          tone={activeModule.published ? 'teal' : 'muted'}
                        />
                      ) : activeModule.completed ? (
                        <StatusPill label="Sudah Selesai" tone="teal" />
                      ) : null}
                    </div>
                    <h2 style={{ fontSize: 'clamp(1.35rem, 2.4vw, 1.85rem)' }}>{activeModule.title}</h2>
                    {activeModule.summary ? <p className="secondary">{activeModule.summary}</p> : null}
                  </div>

                  {role === 'teacher' ? (
                    <div className="row" style={{ gap: '0.45rem' }}>
                      <button type="button" className="btn btn-sm" onClick={() => openEditModule(activeModule)}>
                        <Pencil size={14} aria-hidden="true" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-rust"
                        onClick={() => deleteModule(activeModule.id)}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  ) : null}
                </div>

                <div
                  className="lesson-prose"
                  style={{
                    paddingBlock: '1.25rem',
                    borderBlock: '1px solid var(--border-subtle)',
                  }}
                >
                  {activeModule.content}
                </div>

                <div className="between" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
                  {activeModule.resource_url ? (
                    <a
                      href={activeModule.resource_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-soft btn-sm"
                    >
                      <ExternalLink size={14} aria-hidden="true" />
                      <span>Buka Referensi Tambahan</span>
                    </a>
                  ) : (
                    <span className="text-xs muted">Materi bacaan inti kelas {data.class.subject}</span>
                  )}

                  {role === 'student' ? (
                    <button
                      type="button"
                      className={`btn ${activeModule.completed ? 'btn-soft' : 'btn-primary'}`}
                      disabled={togglingId === activeModule.id}
                      onClick={() => toggleProgress(activeModule)}
                    >
                      <CheckCircle2 size={16} aria-hidden="true" />
                      <span>
                        {activeModule.completed ? 'Tandai Belum Selesai' : 'Tandai Materi Selesai'}
                      </span>
                    </button>
                  ) : (
                    <span className="text-xs secondary">
                      {activeModule.completed_count || 0} dari {data.students.length} siswa telah menyelesaikan modul ini.
                    </span>
                  )}
                </div>
              </article>
            ) : null}
          </div>
        )
      ) : null}

      {/* TAB: EXAMS */}
      {tab === 'exams' ? (
        <section className="card">
          <div className="table-wrapper" tabIndex={0} role="region" aria-label="Daftar ujian kelas">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Judul Ujian</th>
                  <th>Durasi</th>
                  <th>Jumlah Soal</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {data.exams.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', color: 'var(--ink-muted)' }}>
                      Belum ada ujian di kelas ini.
                    </td>
                  </tr>
                ) : (
                  data.exams.map((ex) => {
                    const st = examStatusLabel(ex.status);
                    return (
                      <tr key={ex.id}>
                        <th>{ex.title}</th>
                        <td data-label="Durasi" className="mono">
                          {ex.duration_minutes} mnt
                        </td>
                        <td data-label="Jumlah Soal" className="tabular">
                          {ex.question_count} soal
                        </td>
                        <td data-label="Status">
                          <StatusPill label={st.label} tone={st.tone} />
                        </td>
                        <td data-label="Aksi">
                          {role === 'teacher' ? (
                            <Link
                              href={ex.status === 'live' ? '/live' : `/exams/${ex.id}/edit`}
                              className="btn btn-sm btn-soft"
                            >
                              {ex.status === 'live' ? 'Awasi Live' : 'Edit Soal'}
                            </Link>
                          ) : ex.attempt_status === 'submitted' || ex.attempt_status === 'graded' ? (
                            <Link href={`/results/${ex.attempt_id}`} className="btn btn-sm btn-soft">
                              Lihat Hasil
                            </Link>
                          ) : ex.status === 'live' ? (
                            <Link href={`/take/${ex.id}`} className="btn btn-sm btn-primary">
                              {ex.attempt_status === 'in_progress' ? 'Lanjutkan' : 'Kerjakan'}
                            </Link>
                          ) : (
                            <span className="text-xs muted">{formatDateTime(ex.scheduled_at)}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* TAB: ASSIGNMENTS */}
      {tab === 'assignments' ? <AssignmentsTab classId={classId} role={role} /> : null}

      {/* TAB: ATTENDANCE */}
      {tab === 'attendance' ? (
        <AttendanceTab classId={classId} role={role} students={data.students} />
      ) : null}

      {/* TAB: FORUM & ANNOUNCEMENTS */}
      {tab === 'forum' ? <ForumTab classId={classId} role={role} /> : null}

      {/* TAB: STUDENTS & CLASS REPORT CARD (Teacher/Admin) */}
      {tab === 'students' && (role === 'teacher' || role === 'admin') ? (
        <div className="stack-lg">
          <ClassReportTab classId={classId} />
        </div>
      ) : null}

      {/* Module Editor Modal */}
      <ModalDialog
        open={modModalOpen}
        title={editingMod ? 'Edit Materi Pembelajaran' : 'Tambah Materi Baru'}
        onClose={() => setModModalOpen(false)}
        wide
      >
        <form onSubmit={saveModule} className="dialog-body">
          <FormField label="Judul Materi" errorText="Judul minimal 3 karakter.">
            {(props) => (
              <input
                {...props}
                className="input"
                required
                minLength={3}
                autoFocus
                value={modTitle}
                onChange={(e) => setModTitle(e.target.value)}
                placeholder="Contoh: Energi Mekanik & Kekekalan"
              />
            )}
          </FormField>

          <div className="field">
            <label htmlFor="mod-summary">Ringkasan Singkat</label>
            <input
              id="mod-summary"
              className="input"
              value={modSummary}
              onChange={(e) => setModSummary(e.target.value)}
              placeholder="Tujuan pembelajaran dalam satu kalimat..."
            />
          </div>

          <FormField label="Isi Materi" hint="Mendukung paragraf panjang dan poin bernomor" errorText="Isi materi minimal 10 karakter.">
            {(props) => (
              <textarea
                {...props}
                className="textarea"
                required
                minLength={10}
                style={{ minBlockSize: '200px' }}
                value={modContent}
                onChange={(e) => setModContent(e.target.value)}
                placeholder="Tuliskan penjelasan materi lengkap di sini..."
              />
            )}
          </FormField>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px', gap: '0.75rem' }}>
            <div className="field">
              <label htmlFor="mod-url">Tautan Video / Referensi (Opsional)</label>
              <input
                id="mod-url"
                className="input"
                type="url"
                value={modUrl}
                onChange={(e) => setModUrl(e.target.value)}
                placeholder="https://..."
              />
            </div>
            <div className="field">
              <label htmlFor="mod-min">Estimasi (mnt)</label>
              <input
                id="mod-min"
                className="input mono"
                type="number"
                min={1}
                max={300}
                value={modMinutes}
                onChange={(e) => setModMinutes(Number(e.target.value))}
              />
            </div>
          </div>

          <label className="row text-sm" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={modPublished}
              onChange={(e) => setModPublished(e.target.checked)}
            />
            <span>Terbitkan langsung agar dapat dibaca siswa</span>
          </label>

          <div className="dialog-foot" style={{ margin: '0 -1.4rem -1.35rem' }}>
            <button type="button" className="btn btn-soft" onClick={() => setModModalOpen(false)}>
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={savingMod}>
              {savingMod ? 'Menyimpan...' : 'Simpan Materi'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
