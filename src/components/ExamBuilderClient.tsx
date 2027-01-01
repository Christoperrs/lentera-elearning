'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Circle,
  Plus,
  Radio,
  Save,
  Trash2,
} from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { StatusPill } from './StatusPill';
import { examStatusLabel } from '@/lib/format';
import type { ExamStatus, QuestionType } from '@/lib/types';

interface QuestionItem {
  id: string;
  order_index: number;
  type: QuestionType;
  difficulty: 'Mudah' | 'Sedang' | 'Sulit';
  prompt: string;
  options: string[];
  correct_option: number | null;
  explanation: string;
  points: number;
  approved: boolean;
}

interface ExamDetail {
  id: string;
  title: string;
  description: string;
  class_name: string;
  duration_minutes: number;
  passing_score: number;
  status: ExamStatus;
  scheduled_at: string | null;
}

export function ExamBuilderClient({ examId }: { examId: string }) {
  const [exam, setExam] = useState<ExamDetail | null>(null);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  // Editable exam fields
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [duration, setDuration] = useState(45);
  const [passingScore, setPassingScore] = useState(75);
  const [status, setStatus] = useState<ExamStatus>('draft');
  const [savingExam, setSavingExam] = useState(false);

  // Question modal
  const [qOpen, setQOpen] = useState(false);
  const [editingQ, setEditingQ] = useState<QuestionItem | null>(null);
  const [qType, setQType] = useState<QuestionType>('mcq');
  const [qDiff, setQDiff] = useState<'Mudah' | 'Sedang' | 'Sulit'>('Sedang');
  const [qPrompt, setQPrompt] = useState('');
  const [qOptions, setQOptions] = useState(['', '', '', '']);
  const [qCorrect, setQCorrect] = useState(0);
  const [qExplanation, setQExplanation] = useState('');
  const [qPoints, setQPoints] = useState(20);
  const [savingQ, setSavingQ] = useState(false);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 2400);
  };

  const load = async () => {
    try {
      const res = await fetch(`/api/exams/${examId}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Gagal memuat ujian.');
        return;
      }
      setExam(json.exam);
      setTitle(json.exam.title);
      setDesc(json.exam.description || '');
      setDuration(json.exam.duration_minutes);
      setPassingScore(json.exam.passing_score);
      setStatus(json.exam.status);
      setQuestions(json.questions || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [examId]);

  const saveExamMeta = async (overrideStatus?: ExamStatus) => {
    setError('');
    setSavingExam(true);
    try {
      const res = await fetch(`/api/exams/${examId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          description: desc,
          duration_minutes: duration,
          passing_score: passingScore,
          status: overrideStatus ?? status,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Gagal menyimpan pengaturan ujian.');
        return;
      }
      await load();
      flash(overrideStatus === 'live' ? 'Ujian kini aktif (Live)!' : 'Pengaturan ujian tersimpan.');
    } finally {
      setSavingExam(false);
    }
  };

  const openNewQuestion = (type: QuestionType = 'mcq') => {
    setEditingQ(null);
    setQType(type);
    setQDiff('Sedang');
    setQPrompt('');
    setQOptions(['', '', '', '']);
    setQCorrect(0);
    setQExplanation('');
    setQPoints(type === 'essay' ? 20 : 20);
    setQOpen(true);
  };

  const openEditQuestion = (q: QuestionItem) => {
    setEditingQ(q);
    setQType(q.type);
    setQDiff(q.difficulty);
    setQPrompt(q.prompt);
    const opts = [...(q.options || [])];
    while (opts.length < 4) opts.push('');
    setQOptions(opts.slice(0, 4));
    setQCorrect(q.correct_option ?? 0);
    setQExplanation(q.explanation || '');
    setQPoints(q.points);
    setQOpen(true);
  };

  const saveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSavingQ(true);
    try {
      const payload = {
        type: qType,
        difficulty: qDiff,
        prompt: qPrompt,
        options: qType === 'mcq' ? qOptions : [],
        correct_option: qType === 'mcq' ? qCorrect : null,
        explanation: qExplanation,
        points: qPoints,
      };
      const url = editingQ
        ? `/api/exams/${examId}/questions/${editingQ.id}`
        : `/api/exams/${examId}/questions`;
      const method = editingQ ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Gagal menyimpan soal.');
        return;
      }
      setQOpen(false);
      await load();
      flash(editingQ ? 'Soal diperbarui.' : 'Soal baru ditambahkan.');
    } finally {
      setSavingQ(false);
    }
  };

  const toggleApprove = async (q: QuestionItem) => {
    await fetch(`/api/exams/${examId}/questions/${q.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approved: !q.approved }),
    });
    await load();
  };

  const deleteQuestion = async (qId: string) => {
    if (!confirm('Hapus soal ini?')) return;
    await fetch(`/api/exams/${examId}/questions/${qId}`, { method: 'DELETE' });
    await load();
  };

  if (loading || !exam) {
    return (
      <div className="card" style={{ padding: '2rem', textAlign: 'center' }}>
        <p className="muted">Memuat penyusun ujian...</p>
      </div>
    );
  }

  const totalPoints = questions.reduce((sum, q) => sum + q.points, 0);
  const approvedCount = questions.filter((q) => q.approved).length;
  const mcqCount = questions.filter((q) => q.type === 'mcq').length;
  const essayCount = questions.filter((q) => q.type === 'essay').length;
  const promptSet = new Set(questions.map((q) => q.prompt.trim().toLowerCase()));
  const qualityChecks = [
    { ok: questions.length >= 1, label: `Minimal 1 soal (${questions.length} tersedia)` },
    { ok: promptSet.size === questions.length, label: 'Tidak ada duplikasi pertanyaan' },
    {
      ok: questions.every((q) => q.type === 'essay' || (q.options.length >= 2 && q.correct_option !== null)),
      label: 'Semua kunci pilihan ganda lengkap',
    },
    { ok: approvedCount === questions.length && questions.length > 0, label: `Semua soal disetujui (${approvedCount}/${questions.length})` },
  ];

  const st = examStatusLabel(exam.status);

  return (
    <div className="stack-lg">
      <div className="stack-xs">
        <Link href="/exams" className="row text-sm secondary" style={{ inlineSize: 'fit-content' }}>
          <ArrowLeft size={15} aria-hidden="true" />
          <span>Kembali ke Daftar Ujian</span>
        </Link>

        <header className="page-head" style={{ marginBlockEnd: 0 }}>
          <div>
            <div className="row" style={{ gap: '0.5rem', marginBlockEnd: '0.25rem' }}>
              <StatusPill label={st.label} tone={st.tone} />
              <span className="text-sm muted">{exam.class_name}</span>
            </div>
            <h1>{exam.title}</h1>
          </div>
          <div className="row-wrap">
            <button type="button" className="btn" onClick={() => openNewQuestion('mcq')}>
              <Plus size={16} aria-hidden="true" />
              <span>Tambah Pilihan Ganda</span>
            </button>
            <button type="button" className="btn btn-soft" onClick={() => openNewQuestion('essay')}>
              <Plus size={16} aria-hidden="true" />
              <span>Tambah Esai</span>
            </button>
            {exam.status !== 'live' ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => saveExamMeta('live')}
                disabled={savingExam || questions.length === 0}
              >
                <Radio size={16} aria-hidden="true" />
                <span>Mulai Ujian Live</span>
              </button>
            ) : (
              <Link href="/live" className="btn btn-dark">
                <Radio size={16} aria-hidden="true" />
                <span>Buka Pengawasan Live</span>
              </Link>
            )}
          </div>
        </header>
      </div>

      {error ? (
        <div className="alert alert-rust" role="alert">
          <span>{error}</span>
        </div>
      ) : null}

      <div className="grid-two-aside">
        <div className="stack">
          {/* Exam Settings */}
          <section className="card stack">
            <div className="between">
              <h2 style={{ fontSize: '1.15rem' }}>Pengaturan Paket Ujian</h2>
              <button type="button" className="btn btn-dark btn-sm" onClick={() => saveExamMeta()} disabled={savingExam}>
                <Save size={14} aria-hidden="true" />
                <span>{savingExam ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(200px, 1.8fr) minmax(150px, 1.1fr) 96px 96px', gap: 12 }}>
              <div className="field">
                <label htmlFor="bld-title">Judul Ujian</label>
                <input id="bld-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="bld-status">Status</label>
                <select id="bld-status" className="select" value={status} onChange={(e) => setStatus(e.target.value as ExamStatus)}>
                  <option value="draft">Draf</option>
                  <option value="scheduled">Terjadwal</option>
                  <option value="live">Berlangsung (Live)</option>
                  <option value="closed">Selesai</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="bld-dur">Durasi (mnt)</label>
                <input
                  id="bld-dur"
                  className="input mono"
                  type="number"
                  min={5}
                  max={300}
                  value={duration}
                  onChange={(e) => setDuration(Number(e.target.value))}
                />
              </div>
              <div className="field">
                <label htmlFor="bld-pass">KKM (%)</label>
                <input
                  id="bld-pass"
                  className="input mono"
                  type="number"
                  min={1}
                  max={100}
                  value={passingScore}
                  onChange={(e) => setPassingScore(Number(e.target.value))}
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="bld-desc">Petunjuk Ujian</label>
              <textarea id="bld-desc" className="textarea" style={{ minBlockSize: '74px' }} value={desc} onChange={(e) => setDesc(e.target.value)} />
            </div>
          </section>

          {/* Questions List */}
          {questions.length === 0 ? (
            <div className="card" style={{ padding: '2rem', textAlign: 'center' }}>
              <p className="muted">Belum ada soal. Klik &ldquo;Tambah Pilihan Ganda&rdquo; atau &ldquo;Tambah Esai&rdquo; di atas.</p>
            </div>
          ) : (
            questions.map((q, idx) => (
              <article key={q.id} className="card stack-sm">
                <div className="between" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div className="row-wrap" style={{ gap: '0.45rem' }}>
                    <StatusPill label={`Soal ${idx + 1}`} tone="dark" />
                    <StatusPill label={q.type === 'mcq' ? 'Pilihan Ganda' : 'Esai'} tone={q.type === 'mcq' ? 'blue' : 'amber'} />
                    <StatusPill label={q.difficulty} tone="muted" />
                    <span className="mono text-xs muted">{q.points} poin</span>
                  </div>

                  <div className="row" style={{ gap: 8 }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${q.approved ? 'btn-soft' : 'btn-dark'}`}
                      onClick={() => toggleApprove(q)}
                    >
                      <Check size={14} aria-hidden="true" />
                      <span>{q.approved ? 'Disetujui' : 'Setujui'}</span>
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => openEditQuestion(q)}>
                      Edit
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Hapus soal ${idx + 1}`}
                      onClick={() => deleteQuestion(q.id)}
                    >
                      <Trash2 size={14} color="var(--accent-rust-solid)" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <h2 style={{ fontSize: 19, lineHeight: '26px', fontWeight: 500 }}>
                  {q.prompt}
                </h2>

                {q.type === 'mcq' ? (
                  <div className="option-grid">
                    {q.options.map((opt, optIdx) => {
                      const isKey = optIdx === q.correct_option;
                      return (
                        <div
                          key={optIdx}
                          className="option-choice"
                          aria-pressed={isKey}
                          style={{ cursor: 'default' }}
                        >
                          <span className="option-letter">{'ABCDEF'[optIdx]}</span>
                          <span>{opt}</span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="card-subtle text-sm secondary">
                    <strong>Rubrik / Panduan Koreksi:</strong> {q.explanation || 'Belum ada rubrik khusus.'}
                  </div>
                )}

                {q.type === 'mcq' && q.explanation ? (
                  <p className="text-xs muted">
                    <strong>Pembahasan:</strong> {q.explanation}
                  </p>
                ) : null}
              </article>
            ))
          )}
        </div>

        {/* Sticky Sidebar: Progress & Quality Check */}
        <aside className="stack" style={{ position: 'sticky', insetBlockStart: 16 }}>
          <div className="card-dark stack-sm">
            <h2 style={{ fontSize: 20, color: '#ffffff' }}>Progres Paket</h2>
            <p style={{ fontSize: 16, marginBlock: 4 }}>
              <b className="tabular">{approvedCount}</b> dari {questions.length} disetujui
            </p>
            <div className="meter meter-dark">
              <i style={{ width: `${questions.length ? (approvedCount / questions.length) * 100 : 0}%` }} />
            </div>
            <div className="stack-xs text-xs muted" style={{ paddingBlockStart: 8 }}>
              <div className="between">
                <span>Pilihan Ganda</span>
                <span className="tabular">{mcqCount} soal</span>
              </div>
              <div className="between">
                <span>Esai / Uraian</span>
                <span className="tabular">{essayCount} soal</span>
              </div>
              <div className="between">
                <span>Total Bobot Skor</span>
                <span className="tabular" style={{ color: 'var(--blue-pop)', fontWeight: 600 }}>
                  {totalPoints} poin
                </span>
              </div>
            </div>
          </div>

          <div className="card stack-sm">
            <h2 style={{ fontSize: 20 }}>Pemeriksaan kualitas</h2>
            <ul className="quality-checks">
              {qualityChecks.map((check) => (
                <li key={check.label}>
                  <span
                    className="dot dot-xs"
                    style={{
                      background: check.ok ? 'var(--accent-teal-soft)' : 'var(--page)',
                      color: check.ok ? 'var(--accent-teal-ink)' : 'var(--muted)',
                    }}
                  >
                    {check.ok ? (
                      <Check size={16} strokeWidth={2} aria-hidden="true" />
                    ) : (
                      <Circle size={14} strokeWidth={1.75} aria-hidden="true" />
                    )}
                  </span>
                  <span className={check.ok ? '' : 'muted'}>{check.label}</span>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>

      {/* Add/Edit Question Modal */}
      <ModalDialog
        open={qOpen}
        title={editingQ ? 'Edit Soal' : 'Tambah Soal Baru'}
        onClose={() => setQOpen(false)}
        wide
      >
        <form onSubmit={saveQuestion} className="dialog-body">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 120px', gap: '0.75rem' }}>
            <div className="field">
              <label htmlFor="q-type">Jenis Soal</label>
              <select
                id="q-type"
                className="select"
                value={qType}
                onChange={(e) => setQType(e.target.value as QuestionType)}
              >
                <option value="mcq">Pilihan Ganda</option>
                <option value="essay">Esai / Uraian</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="q-diff">Tingkat Kesulitan</label>
              <select
                id="q-diff"
                className="select"
                value={qDiff}
                onChange={(e) => setQDiff(e.target.value as 'Mudah' | 'Sedang' | 'Sulit')}
              >
                <option value="Mudah">Mudah</option>
                <option value="Sedang">Sedang</option>
                <option value="Sulit">Sulit</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="q-pts">Poin</label>
              <input
                id="q-pts"
                className="input mono"
                type="number"
                min={1}
                max={100}
                required
                value={qPoints}
                onChange={(e) => setQPoints(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="q-prompt">Pertanyaan</label>
            <textarea
              id="q-prompt"
              className="textarea"
              required
              minLength={5}
              autoFocus
              value={qPrompt}
              onChange={(e) => setQPrompt(e.target.value)}
              placeholder="Tuliskan pertanyaan dengan jelas..."
            />
          </div>

          {qType === 'mcq' ? (
            <div className="stack-xs">
              <span className="text-sm" style={{ fontWeight: 600 }}>
                Opsi Jawaban (pilih satu kunci benar)
              </span>
              {qOptions.map((opt, idx) => (
                <div key={idx} className="row" style={{ gap: '0.5rem' }}>
                  <input
                    type="radio"
                    name="correct_option"
                    checked={qCorrect === idx}
                    onChange={() => setQCorrect(idx)}
                    aria-label={`Tandai opsi ${'ABCD'[idx]} sebagai kunci benar`}
                  />
                  <span className="mono text-xs" style={{ inlineSize: 18 }}>
                    {'ABCD'[idx]}.
                  </span>
                  <input
                    className="input"
                    required={idx < 2}
                    value={opt}
                    onChange={(e) => {
                      const copy = [...qOptions];
                      copy[idx] = e.target.value;
                      setQOptions(copy);
                    }}
                    placeholder={`Pilihan ${'ABCD'[idx]}`}
                  />
                </div>
              ))}
            </div>
          ) : null}

          <div className="field">
            <label htmlFor="q-exp">
              {qType === 'mcq' ? 'Pembahasan (ditampilkan setelah ujian dinilai)' : 'Rubrik Penilaian Esai'}
            </label>
            <textarea
              id="q-exp"
              className="textarea"
              style={{ minBlockSize: '82px' }}
              value={qExplanation}
              onChange={(e) => setQExplanation(e.target.value)}
              placeholder={
                qType === 'mcq' ? 'Penjelasan singkat langkah penyelesaian...' : 'Poin-poin kunci untuk acuan koreksi guru...'
              }
            />
          </div>

          <div className="dialog-foot" style={{ margin: '0 -24px -22px' }}>
            <button type="button" className="btn btn-soft" onClick={() => setQOpen(false)}>
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={savingQ}>
              {savingQ ? 'Menyimpan...' : 'Simpan Soal'}
            </button>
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
