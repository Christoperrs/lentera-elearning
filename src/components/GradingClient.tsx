'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BarChart3, Check, ClipboardCheck, Download } from 'lucide-react';
import { AvatarBadge } from './AvatarBadge';
import { StatusPill } from './StatusPill';
import { attemptStatusLabel, formatDateTime } from '@/lib/format';
import type { AvatarTone } from '@/lib/types';

interface EssayQueueItem {
  answer_id: string;
  attempt_id: string;
  question_id: string;
  essay_text: string;
  points_awarded: number | null;
  teacher_feedback: string;
  prompt: string;
  rubric: string;
  max_points: number;
  difficulty: string;
  submitted_at: string | null;
  exam_id: string;
  exam_title: string;
  class_name: string;
  student_name: string;
  avatar_tone: AvatarTone;
}

interface ExamOption {
  id: string;
  title: string;
  class_name: string;
  status: string;
}

interface AnalyticsPayload {
  exam: { id: string; title: string; class_name: string; passing_score: number };
  summary: {
    totalAttempts: number;
    completedCount: number;
    average: number;
    highest: number;
    lowest: number;
    passRate: number;
    passedCount: number;
  };
  distribution: Array<{ label: string; count: number }>;
  itemAnalysis: Array<{
    id: string;
    order_index: number;
    type: string;
    difficulty: string;
    prompt: string;
    points: number;
    answered_count: number;
    accuracy: number | null;
  }>;
  gradebook: Array<{
    attempt_id: string;
    student_name: string;
    student_email: string;
    avatar_tone: AvatarTone;
    status: string;
    auto_score: number;
    manual_score: number;
    total_score: number;
    max_score: number;
    percent: number;
    passed: boolean;
    submitted_at: string | null;
  }>;
}

export function GradingClient() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get('tab') === 'analytics' ? 'analytics' : 'queue';
  const [tab, setTab] = useState<'queue' | 'analytics'>(initialTab);
  const [queueFilter, setQueueFilter] = useState<'pending' | 'all'>('pending');
  const [queue, setQueue] = useState<EssayQueueItem[]>([]);
  const [exams, setExams] = useState<ExamOption[]>([]);
  const [selectedExamId, setSelectedExamId] = useState('');
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [scoresDraft, setScoresDraft] = useState<Record<string, { points: number; feedback: string }>>({});
  const [savingId, setSavingId] = useState('');
  const [toast, setToast] = useState('');
  const [loading, setLoading] = useState(true);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? '' : c)), 2400);
  };

  const loadQueue = async (filter: 'pending' | 'all') => {
    const res = await fetch(`/api/attempts?filter=${filter}`, { cache: 'no-store' });
    const json = await res.json();
    const list = (json.queue || []) as EssayQueueItem[];
    setQueue(list);
    setExams(json.exams || []);
    setSelectedExamId((prev) => prev || json.exams?.[0]?.id || '');

    const draft: Record<string, { points: number; feedback: string }> = {};
    list.forEach((item) => {
      draft[item.answer_id] = {
        points: item.points_awarded ?? Math.round(item.max_points * 0.8),
        feedback: item.teacher_feedback || '',
      };
    });
    setScoresDraft(draft);
    setLoading(false);
  };

  useEffect(() => {
    loadQueue(queueFilter);
  }, [queueFilter]);

  useEffect(() => {
    if (tab !== 'analytics' || !selectedExamId) return;
    fetch(`/api/exams/${selectedExamId}/analytics`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((json) => setAnalytics(json));
  }, [tab, selectedExamId]);

  const submitGrade = async (item: EssayQueueItem) => {
    const d = scoresDraft[item.answer_id];
    if (!d) return;
    setSavingId(item.answer_id);
    try {
      const res = await fetch(`/api/attempts/${item.attempt_id}/grade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question_id: item.question_id,
          points_awarded: d.points,
          teacher_feedback: d.feedback,
        }),
      });
      if (res.ok) {
        flash(`Nilai esai ${item.student_name} disimpan.`);
        await loadQueue(queueFilter);
      }
    } finally {
      setSavingId('');
    }
  };

  const maxBucket = analytics ? Math.max(1, ...analytics.distribution.map((d) => d.count)) : 1;

  return (
    <div className="stack-lg">
      <header className="page-head" style={{ marginBlockEnd: 0 }}>
        <div>
          <h1>Koreksi &amp; Analitik Nilai</h1>
          <p>Nilai jawaban esai dengan rubrik, tinjau analisis butir soal, dan ekspor rekap CSV.</p>
        </div>

        <div className="seg-tabs" role="tablist" aria-label="Mode penilaian">
          <button type="button" role="tab" aria-selected={tab === 'queue'} onClick={() => setTab('queue')}>
            <ClipboardCheck size={14} style={{ display: 'inline', verticalAlign: '-2px', marginInlineEnd: 6 }} aria-hidden="true" />
            Antrean Koreksi Esai
          </button>
          <button type="button" role="tab" aria-selected={tab === 'analytics'} onClick={() => setTab('analytics')}>
            <BarChart3 size={14} style={{ display: 'inline', verticalAlign: '-2px', marginInlineEnd: 6 }} aria-hidden="true" />
            Analitik &amp; Rekap CSV
          </button>
        </div>
      </header>

      {tab === 'queue' ? (
        <div className="stack">
          <div className="between" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
            <div className="seg-tabs" role="group" aria-label="Filter esai">
              <button
                type="button"
                aria-pressed={queueFilter === 'pending'}
                onClick={() => setQueueFilter('pending')}
              >
                Menunggu Koreksi
              </button>
              <button type="button" aria-pressed={queueFilter === 'all'} onClick={() => setQueueFilter('all')}>
                Semua Esai
              </button>
            </div>
            <span className="text-sm muted">{queue.length} jawaban ditampilkan</span>
          </div>

          {loading ? (
            <div className="card" style={{ padding: '2rem', textAlign: 'center' }}>
              <p className="muted">Memuat antrean koreksi...</p>
            </div>
          ) : queue.length === 0 ? (
            <div className="card" style={{ padding: '2.5rem', textAlign: 'center' }}>
              <p className="secondary">
                {queueFilter === 'pending'
                  ? 'Seluruh jawaban esai sudah selesai dikoreksi!'
                  : 'Belum ada jawaban esai yang terkumpul.'}
              </p>
            </div>
          ) : (
            queue.map((item) => {
              const draft = scoresDraft[item.answer_id] || { points: 0, feedback: '' };
              return (
                <article key={item.answer_id} className="card stack">
                  <div className="between" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
                    <div className="row">
                      <AvatarBadge name={item.student_name} tone={item.avatar_tone} size="md" />
                      <div>
                        <div style={{ fontWeight: 600 }}>{item.student_name}</div>
                        <div className="text-xs muted">
                          {item.exam_title} · {item.class_name} · {formatDateTime(item.submitted_at)}
                        </div>
                      </div>
                    </div>
                    <StatusPill
                      label={item.points_awarded === null ? 'Belum Dinilai' : `${item.points_awarded} / ${item.max_points} poin`}
                      tone={item.points_awarded === null ? 'amber' : 'teal'}
                    />
                  </div>

                  <div className="grid-two-aside">
                    <div className="stack-sm">
                      <div className="card-subtle stack-xs">
                        <span className="text-xs muted" style={{ fontWeight: 600, textTransform: 'uppercase' }}>
                          Soal Esai (Maks {item.max_points} poin)
                        </span>
                        <p style={{ fontWeight: 600 }}>{item.prompt}</p>
                        {item.rubric ? (
                          <p className="text-xs secondary" style={{ marginBlockStart: '0.25rem' }}>
                            <strong>Rubrik:</strong> {item.rubric.replace(/^rubrik:\s*/i, '')}
                          </p>
                        ) : null}
                      </div>

                      <div className="stack-xs">
                        <span className="text-xs muted" style={{ fontWeight: 600, textTransform: 'uppercase' }}>
                          Jawaban Siswa
                        </span>
                        <p className="lesson-prose" style={{ fontSize: '0.94rem' }}>
                          {item.essay_text || '(Siswa tidak mengisi jawaban)'}
                        </p>
                      </div>
                    </div>

                    <div className="card-subtle stack-sm">
                      <div className="field">
                        <label htmlFor={`pts-${item.answer_id}`}>
                          Berikan Skor (0 – {item.max_points})
                        </label>
                        <input
                          id={`pts-${item.answer_id}`}
                          className="input mono"
                          type="number"
                          min={0}
                          max={item.max_points}
                          value={draft.points}
                          onChange={(e) =>
                            setScoresDraft((prev) => ({
                              ...prev,
                              [item.answer_id]: { ...draft, points: Number(e.target.value) },
                            }))
                          }
                        />
                      </div>

                      <div className="field">
                        <label htmlFor={`fb-${item.answer_id}`}>Umpan Balik Guru</label>
                        <textarea
                          id={`fb-${item.answer_id}`}
                          className="textarea"
                          style={{ minBlockSize: '84px' }}
                          value={draft.feedback}
                          onChange={(e) =>
                            setScoresDraft((prev) => ({
                              ...prev,
                              [item.answer_id]: { ...draft, feedback: e.target.value },
                            }))
                          }
                          placeholder="Berikan catatan penguatan atau perbaikan..."
                        />
                      </div>

                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={savingId === item.answer_id}
                        onClick={() => submitGrade(item)}
                      >
                        <Check size={16} aria-hidden="true" />
                        <span>{savingId === item.answer_id ? 'Menyimpan...' : 'Simpan Nilai'}</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      ) : (
        <div className="stack-lg">
          <div className="between" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
            <div className="row" style={{ gap: '0.6rem', flexWrap: 'wrap' }}>
              <label htmlFor="an-exam" className="text-sm" style={{ fontWeight: 600 }}>
                Pilih Paket Ujian:
              </label>
              <select
                id="an-exam"
                className="select"
                style={{ inlineSize: 'auto', minInlineSize: '250px' }}
                value={selectedExamId}
                onChange={(e) => setSelectedExamId(e.target.value)}
              >
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.title} ({ex.class_name})
                  </option>
                ))}
              </select>
            </div>

            {selectedExamId ? (
              <a
                href={`/api/exams/${selectedExamId}/export`}
                className="btn btn-dark"
                download
              >
                <Download size={16} aria-hidden="true" />
                <span>Unduh Rekap CSV</span>
              </a>
            ) : null}
          </div>

          {analytics ? (
            <>
              <div className="grid-kpi">
                <div className="card stack-xs">
                  <span className="text-xs muted">Rata-rata Kelas</span>
                  <div className="bento-stat-val">{analytics.summary.average}%</div>
                  <span className="text-xs secondary">KKM: {analytics.exam.passing_score}%</span>
                </div>
                <div className="card stack-xs">
                  <span className="text-xs muted">Tingkat Kelulusan</span>
                  <div className="bento-stat-val">{analytics.summary.passRate}%</div>
                  <span className="text-xs secondary">
                    {analytics.summary.passedCount} dari {analytics.summary.completedCount} siswa lulus
                  </span>
                </div>
                <div className="card stack-xs">
                  <span className="text-xs muted">Nilai Tertinggi</span>
                  <div className="bento-stat-val">{analytics.summary.highest}%</div>
                </div>
                <div className="card stack-xs">
                  <span className="text-xs muted">Nilai Terendah</span>
                  <div className="bento-stat-val">{analytics.summary.lowest}%</div>
                </div>
              </div>

              <div className="grid-two-aside">
                <section className="card stack">
                  <h2 style={{ fontSize: '1.15rem' }}>Analisis Butir Soal</h2>
                  <div className="table-wrapper" tabIndex={0} role="region" aria-label="Analisis butir soal">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>No</th>
                          <th>Pertanyaan</th>
                          <th>Jenis</th>
                          <th>Ketepatan</th>
                        </tr>
                      </thead>
                      <tbody>
                        {analytics.itemAnalysis.map((q) => (
                          <tr key={q.id}>
                            <th className="mono">{q.order_index}</th>
                            <td data-label="Pertanyaan">{q.prompt}</td>
                            <td data-label="Jenis">
                              <StatusPill label={q.type === 'mcq' ? 'PG' : 'Esai'} tone={q.type === 'mcq' ? 'blue' : 'amber'} />
                            </td>
                            <td data-label="Ketepatan" className="mono" style={{ fontWeight: 600 }}>
                              {q.accuracy !== null ? (
                                <span style={{ color: q.accuracy < 60 ? 'var(--accent-rust-ink)' : 'var(--accent-teal-ink)' }}>
                                  {q.accuracy}%
                                </span>
                              ) : (
                                '-'
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <aside className="card stack" style={{ minBlockSize: '260px' }}>
                  <h2 style={{ fontSize: '1.15rem' }}>Distribusi Skor</h2>
                  <div className="bar-chart">
                    {analytics.distribution.map((b) => (
                      <div key={b.label} className="bar-col">
                        <span className="text-xs mono muted">{b.count}</span>
                        <div
                          className={`bar-fill${b.count === maxBucket && b.count > 0 ? ' is-peak' : ''}`}
                          style={{ height: `${b.count > 0 ? Math.max(12, Math.round((b.count / maxBucket) * 100)) : 4}%` }}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="bar-labels mono">
                    {analytics.distribution.map((b) => (
                      <span key={b.label}>{b.label}</span>
                    ))}
                  </div>
                </aside>
              </div>

              <section className="card stack">
                <h2 style={{ fontSize: '1.15rem' }}>Daftar Nilai Siswa</h2>
                <div className="table-wrapper" tabIndex={0} role="region" aria-label="Daftar nilai siswa">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Siswa</th>
                        <th>Skor PG</th>
                        <th>Skor Esai</th>
                        <th>Total</th>
                        <th>Status</th>
                        <th>Hasil</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analytics.gradebook.length === 0 ? (
                        <tr>
                          <td colSpan={6} style={{ textAlign: 'center', color: 'var(--ink-muted)' }}>
                            Belum ada peserta pada ujian ini.
                          </td>
                        </tr>
                      ) : (
                        analytics.gradebook.map((row) => {
                          const st = attemptStatusLabel(row.status);
                          return (
                            <tr key={row.attempt_id}>
                              <th>
                                <span className="row" style={{ gap: '0.5rem' }}>
                                  <AvatarBadge name={row.student_name} tone={row.avatar_tone} size="sm" />
                                  <span>{row.student_name}</span>
                                </span>
                              </th>
                              <td data-label="Skor PG" className="mono">
                                {row.auto_score}
                              </td>
                              <td data-label="Skor Esai" className="mono">
                                {row.manual_score}
                              </td>
                              <td data-label="Total" className="mono" style={{ fontWeight: 600 }}>
                                {row.percent}%
                              </td>
                              <td data-label="Status">
                                <StatusPill label={st.label} tone={st.tone} />
                              </td>
                              <td data-label="Hasil">
                                {row.status === 'in_progress' ? (
                                  '-'
                                ) : (
                                  <StatusPill
                                    label={row.passed ? 'Lulus' : 'Remedial'}
                                    tone={row.passed ? 'teal' : 'rust'}
                                  />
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
            </>
          ) : null}
        </div>
      )}

      {toast ? (
        <div className="toast" role="status">
          <Check size={16} color="var(--accent-sky)" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      ) : null}
    </div>
  );
}
