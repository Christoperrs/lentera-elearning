'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { BookOpen, Check, Copy, FileText, Plus, Users } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { StatusPill } from './StatusPill';
import { FormField, useFormValidationAnnouncer } from './FormField';
import type { AvatarTone, UserRole } from '@/lib/types';

interface ClassRow {
  id: string;
  name: string;
  subject: string;
  grade_level: string;
  description: string;
  join_code: string;
  accent_tone: AvatarTone;
  teacher_name?: string;
  student_count?: number;
  module_count: number;
  completed_modules?: number;
  exam_count: number;
  live_exam_count: number;
}

export function ClassesClient({ role }: { role: UserRole }) {
  useFormValidationAnnouncer();
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [copiedId, setCopiedId] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Create form
  const [name, setName] = useState('');
  const [subject, setSubject] = useState('');
  const [gradeLevel, setGradeLevel] = useState('');
  const [description, setDescription] = useState('');
  const [tone, setTone] = useState<AvatarTone>('teal');

  // Join form
  const [joinCode, setJoinCode] = useState('');

  const loadClasses = async () => {
    try {
      const res = await fetch('/api/classes', { cache: 'no-store' });
      const json = await res.json();
      setClasses(json.classes || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClasses();
  }, []);

  const copyCode = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      setTimeout(() => setCopiedId(''), 1800);
    } catch {
      // ignore
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          subject,
          grade_level: gradeLevel,
          description,
          accent_tone: tone,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Gagal membuat kelas.');
        return;
      }
      setName('');
      setSubject('');
      setGradeLevel('');
      setDescription('');
      setCreateOpen(false);
      await loadClasses();
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/classes/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ join_code: joinCode }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Kode kelas tidak ditemukan.');
        return;
      }
      setJoinCode('');
      setJoinOpen(false);
      await loadClasses();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="stack-lg">
      <header className="page-head" style={{ marginBlockEnd: 0 }}>
        <div>
          <h1>Kelas &amp; Materi Pembelajaran</h1>
          <p>
            {role === 'teacher'
              ? 'Buat kelas, bagikan kode gabung unik, dan susun modul bacaan terstruktur.'
              : 'Pelajari modul dari kelas Anda dan tandai progres belajar yang sudah selesai.'}
          </p>
        </div>

        {role === 'teacher' ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setError('');
              setCreateOpen(true);
            }}
          >
            <Plus size={16} aria-hidden="true" />
            <span>Buat Kelas Baru</span>
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setError('');
              setJoinOpen(true);
            }}
          >
            <Plus size={16} aria-hidden="true" />
            <span>Gabung Kode Kelas</span>
          </button>
        )}
      </header>

      {loading ? (
        <div className="card" style={{ padding: '2rem', textAlign: 'center' }}>
          <p className="muted">Memuat daftar kelas...</p>
        </div>
      ) : classes.length === 0 ? (
        <div className="card stack" style={{ padding: '2.5rem', textAlign: 'center', justifyItems: 'center' }}>
          <p className="secondary">
            {role === 'teacher'
              ? 'Belum ada kelas yang dibuat. Mulai dengan membuat kelas pertama Anda.'
              : 'Anda belum bergabung ke kelas mana pun. Gunakan kode kelas dari guru Anda.'}
          </p>
        </div>
      ) : (
        <div className="grid-cards">
          {classes.map((cls) => {
            const pct =
              role === 'student' && cls.module_count > 0
                ? Math.round(((cls.completed_modules || 0) / cls.module_count) * 100)
                : 0;
            return (
              <article key={cls.id} className="card stack" style={{ justifyContent: 'space-between' }}>
                <div className="stack-sm">
                  <div className="between">
                    <StatusPill label={cls.subject} tone={cls.accent_tone} />
                    <span className="mono text-xs muted">{cls.grade_level}</span>
                  </div>

                  <Link href={`/classes/${cls.id}`}>
                    <h2 style={{ fontSize: '1.2rem' }}>{cls.name}</h2>
                  </Link>
                  <p className="text-sm secondary">
                    {cls.description || 'Ruang belajar dan evaluasi kelas.'}
                  </p>
                  {cls.teacher_name ? <p className="text-xs muted">Pengajar: {cls.teacher_name}</p> : null}
                </div>

                <div className="stack-sm">
                  {role === 'student' ? (
                    <div className="stack-xs">
                      <div className="between text-xs">
                        <span className="secondary">
                          Progres materi: {cls.completed_modules || 0}/{cls.module_count}
                        </span>
                        <span className="mono" style={{ fontWeight: 700 }}>
                          {pct}%
                        </span>
                      </div>
                      <div className="meter">
                        <i style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  ) : (
                    <div className="row-wrap text-xs secondary" style={{ gap: '0.85rem' }}>
                      <span className="row" style={{ gap: '0.3rem' }}>
                        <Users size={14} aria-hidden="true" />
                        {cls.student_count || 0} siswa
                      </span>
                      <span className="row" style={{ gap: '0.3rem' }}>
                        <BookOpen size={14} aria-hidden="true" />
                        {cls.module_count} modul
                      </span>
                      <span className="row" style={{ gap: '0.3rem' }}>
                        <FileText size={14} aria-hidden="true" />
                        {cls.exam_count} ujian
                      </span>
                    </div>
                  )}

                  <div
                    className="between"
                    style={{
                      paddingBlockStart: '0.75rem',
                      borderBlockStart: '1px solid var(--border-subtle)',
                    }}
                  >
                    <button
                      type="button"
                      className="btn btn-soft btn-sm mono"
                      onClick={() => copyCode(cls.id, cls.join_code)}
                      title="Salin kode gabung kelas"
                    >
                      {copiedId === cls.id ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                      <span>{copiedId === cls.id ? 'Disalin' : cls.join_code}</span>
                    </button>

                    <Link href={`/classes/${cls.id}`} className="btn btn-dark btn-sm">
                      {role === 'teacher' ? 'Kelola Kelas' : 'Buka Materi'}
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Teacher Create Class Dialog */}
      <ModalDialog open={createOpen} title="Buat Kelas Baru" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreate} className="dialog-body">
          {error ? (
            <div className="alert alert-rust" role="alert">
              <span>{error}</span>
            </div>
          ) : null}

          <FormField label="Nama Kelas" errorText="Nama kelas minimal 3 karakter.">
            {(props) => (
              <input
                {...props}
                className="input"
                required
                minLength={3}
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Biologi XI-B: Sel & Genetika"
              />
            )}
          </FormField>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <FormField label="Mata Pelajaran" errorText="Wajib diisi.">
              {(props) => (
                <input
                  {...props}
                  className="input"
                  required
                  minLength={2}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Biologi"
                />
              )}
            </FormField>
            <FormField label="Tingkat" errorText="Wajib diisi.">
              {(props) => (
                <input
                  {...props}
                  className="input"
                  required
                  value={gradeLevel}
                  onChange={(e) => setGradeLevel(e.target.value)}
                  placeholder="Kelas XI"
                />
              )}
            </FormField>
          </div>

          <div className="field">
            <label htmlFor="class-tone">Warna Label Kelas</label>
            <select
              id="class-tone"
              className="select"
              value={tone}
              onChange={(e) => setTone(e.target.value as AvatarTone)}
            >
              <option value="teal">Biru Cobalt</option>
              <option value="amber">Kuning Amber</option>
              <option value="blue">Biru Langit</option>
              <option value="rust">Terracotta</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="class-desc">Deskripsi Singkat</label>
            <textarea
              id="class-desc"
              className="textarea"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ringkasan topik pembelajaran semester ini..."
            />
          </div>

          <div className="dialog-foot" style={{ margin: '0 -1.4rem -1.35rem' }}>
            <button type="button" className="btn btn-soft" onClick={() => setCreateOpen(false)}>
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Menyimpan...' : 'Buat Kelas'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Student Join Class Dialog */}
      <ModalDialog open={joinOpen} title="Gabung dengan Kode Kelas" onClose={() => setJoinOpen(false)}>
        <form onSubmit={handleJoin} className="dialog-body">
          {error ? (
            <div className="alert alert-rust" role="alert">
              <span>{error}</span>
            </div>
          ) : null}

          <FormField
            label="Kode Kelas"
            hint="Masukkan kode unik dari guru (contoh: FIS-10A, MAT-10A, KIM-09B)"
            errorText="Masukkan kode kelas minimal 4 karakter."
          >
            {(props) => (
              <input
                {...props}
                className="input mono"
                required
                minLength={4}
                autoFocus
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="FIS-10A"
              />
            )}
          </FormField>

          <div className="dialog-foot" style={{ margin: '0 -1.4rem -1.35rem' }}>
            <button type="button" className="btn btn-soft" onClick={() => setJoinOpen(false)}>
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Memeriksa...' : 'Gabung Kelas'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
