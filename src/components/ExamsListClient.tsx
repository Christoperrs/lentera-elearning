'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Pencil, Plus, Radio, Trash2 } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { StatusPill } from './StatusPill';
import { FormField, useFormValidationAnnouncer } from './FormField';
import { examStatusLabel } from '@/lib/format';

interface ExamRow {
  id: string;
  class_id: string;
  class_name: string;
  title: string;
  duration_minutes: number;
  passing_score: number;
  status: string;
  question_count: number;
  approved_count: number;
  enrolled_count: number;
  submitted_count: number;
  average_score: number | null;
}

interface ClassOption {
  id: string;
  name: string;
}

export function ExamsListClient() {
  useFormValidationAnnouncer();
  const router = useRouter();
  const [exams, setExams] = useState<ExamRow[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);

  const [classId, setClassId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [duration, setDuration] = useState(45);
  const [passingScore, setPassingScore] = useState(75);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const [exRes, clRes] = await Promise.all([
        fetch('/api/exams', { cache: 'no-store' }),
        fetch('/api/classes', { cache: 'no-store' }),
      ]);
      const exJson = await exRes.json();
      const clJson = await clRes.json();
      setExams(exJson.exams || []);
      const clsList = clJson.classes || [];
      setClasses(clsList);
      if (clsList.length && !classId) setClassId(clsList[0].id);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setCreating(true);
    try {
      const res = await fetch('/api/exams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          class_id: classId,
          title,
          description,
          duration_minutes: duration,
          passing_score: passingScore,
          status: 'draft',
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Gagal membuat ujian.');
        return;
      }
      setCreateOpen(false);
      router.push(`/exams/${json.exam.id}/edit`);
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: string, examTitle: string) => {
    if (!confirm(`Hapus ujian "${examTitle}" beserta seluruh soal dan nilai?`)) return;
    await fetch(`/api/exams/${id}`, { method: 'DELETE' });
    await load();
  };

  const visible = exams.filter((ex) => filter === 'all' || ex.status === filter);

  return (
    <div className="stack-lg">
      <header className="page-head" style={{ marginBlockEnd: 0 }}>
        <div>
          <h1>Manajemen Ujian</h1>
          <p>Susun paket soal pilihan ganda dan esai, jadwalkan waktu, atau mulai sesi live.</p>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setError('');
            setCreateOpen(true);
          }}
        >
          <Plus size={16} aria-hidden="true" />
          <span>Buat Ujian Baru</span>
        </button>
      </header>

      <div className="between" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
        <div className="seg-tabs" role="group" aria-label="Filter status ujian">
          {(
            [
              ['all', 'Semua'],
              ['live', 'Berlangsung'],
              ['scheduled', 'Terjadwal'],
              ['draft', 'Draf'],
              ['closed', 'Selesai'],
            ] as const
          ).map(([val, lbl]) => (
            <button key={val} type="button" aria-pressed={filter === val} onClick={() => setFilter(val)}>
              {lbl}
            </button>
          ))}
        </div>
        <span className="text-sm muted">{visible.length} paket ujian</span>
      </div>

      <section className="card">
        {loading ? (
          <p className="muted" style={{ padding: '1rem', textAlign: 'center' }}>
            Memuat daftar ujian...
          </p>
        ) : (
          <div className="table-wrapper" tabIndex={0} role="region" aria-label="Daftar paket ujian">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Judul Ujian</th>
                  <th>Kelas</th>
                  <th>Soal Disetujui</th>
                  <th>Durasi</th>
                  <th>Terkumpul</th>
                  <th>Rata-rata</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {visible.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', color: 'var(--ink-muted)' }}>
                      Tidak ada ujian pada kategori ini.
                    </td>
                  </tr>
                ) : (
                  visible.map((ex) => {
                    const st = examStatusLabel(ex.status);
                    return (
                      <tr key={ex.id}>
                        <th>
                          <Link
                            href={`/exams/${ex.id}/edit`}
                            style={{ textDecoration: 'underline', textDecorationColor: 'var(--border-strong)' }}
                          >
                            {ex.title}
                          </Link>
                        </th>
                        <td data-label="Kelas" className="secondary">
                          {ex.class_name}
                        </td>
                        <td data-label="Soal" className="mono">
                          {ex.approved_count}/{ex.question_count}
                        </td>
                        <td data-label="Durasi" className="mono">
                          {ex.duration_minutes} mnt
                        </td>
                        <td data-label="Terkumpul" className="mono">
                          {ex.submitted_count}/{ex.enrolled_count}
                        </td>
                        <td data-label="Rata-rata" className="mono">
                          {ex.average_score !== null ? `${Math.round(ex.average_score)}%` : '-'}
                        </td>
                        <td data-label="Status">
                          <StatusPill label={st.label} tone={st.tone} />
                        </td>
                        <td data-label="Aksi">
                          <div className="row" style={{ gap: '0.35rem' }}>
                            <Link href={`/exams/${ex.id}/edit`} className="btn btn-sm btn-soft">
                              <Pencil size={13} aria-hidden="true" />
                              <span>Edit</span>
                            </Link>
                            {ex.status === 'live' ? (
                              <Link href="/live" className="btn btn-sm btn-dark">
                                <Radio size={13} aria-hidden="true" />
                                <span>Live</span>
                              </Link>
                            ) : null}
                            <button
                              type="button"
                              className="icon-btn"
                              aria-label={`Hapus ${ex.title}`}
                              onClick={() => handleDelete(ex.id, ex.title)}
                            >
                              <Trash2 size={14} color="var(--accent-rust)" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ModalDialog open={createOpen} title="Buat Paket Ujian Baru" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreate} className="dialog-body">
          {error ? (
            <div className="alert alert-rust" role="alert">
              <span>{error}</span>
            </div>
          ) : null}

          <div className="field">
            <label htmlFor="ex-class">Pilih Kelas</label>
            <select
              id="ex-class"
              className="select"
              required
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <FormField label="Judul Ujian" errorText="Judul minimal 3 karakter.">
            {(props) => (
              <input
                {...props}
                className="input"
                required
                minLength={3}
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Ulangan Harian Hukum Newton"
              />
            )}
          </FormField>

          <div className="field">
            <label htmlFor="ex-desc">Petunjuk / Deskripsi</label>
            <textarea
              id="ex-desc"
              className="textarea"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Cakupan materi dan aturan pengerjaan..."
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <FormField label="Durasi (Menit)" errorText="Minimal 5 menit.">
              {(props) => (
                <input
                  {...props}
                  className="input mono"
                  type="number"
                  required
                  min={5}
                  max={300}
                  value={duration}
                  onChange={(e) => setDuration(Number(e.target.value))}
                />
              )}
            </FormField>
            <FormField label="KKM / Nilai Lulus (%)" errorText="Rentang 1–100.">
              {(props) => (
                <input
                  {...props}
                  className="input mono"
                  type="number"
                  required
                  min={1}
                  max={100}
                  value={passingScore}
                  onChange={(e) => setPassingScore(Number(e.target.value))}
                />
              )}
            </FormField>
          </div>

          <div className="dialog-foot" style={{ margin: '0 -1.4rem -1.35rem' }}>
            <button type="button" className="btn btn-soft" onClick={() => setCreateOpen(false)}>
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={creating || classes.length === 0}>
              {creating ? 'Membuat...' : 'Buat & Lanjut Susun Soal'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
