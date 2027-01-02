'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, MessageSquare, XCircle } from 'lucide-react';
import { StatusPill } from './StatusPill';
import { attemptStatusLabel, formatDateTime } from '@/lib/format';

interface ReviewQuestion {
  id: string;
  order_index: number;
  type: 'mcq' | 'essay';
  difficulty: string;
  prompt: string;
  options: string[];
  correct_option?: number | null;
  explanation?: string;
  points: number;
  answer: {
    selected_option: number | null;
    essay_text: string;
    is_correct?: boolean | null;
    points_awarded?: number | null;
    teacher_feedback?: string;
  };
}

interface ReviewPayload {
  attempt: {
    id: string;
    exam_title: string;
    class_name: string;
    status: string;
    passing_score: number;
    auto_score: number;
    manual_score: number;
    total_score: number;
    max_score: number;
    submitted_at: string | null;
  };
  questions: ReviewQuestion[];
}

export function ResultDetailClient({ attemptId }: { attemptId: string }) {
  const [data, setData] = useState<ReviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch(`/api/attempts/${attemptId}`, { cache: 'no-store' })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || 'Gagal memuat pembahasan.');
          return;
        }
        setData(json);
      })
      .finally(() => setLoading(false));
  }, [attemptId]);

  if (loading) {
    return (
      <div className="card" style={{ padding: '2rem', textAlign: 'center' }}>
        <p className="muted">Memuat rincian hasil ujian...</p>
      </div>
    );
  }

  if (error || !data) {
    return <div className="alert alert-rust">{error || 'Hasil tidak ditemukan.'}</div>;
  }

  const pct =
    data.attempt.max_score > 0
      ? Math.round((data.attempt.total_score / data.attempt.max_score) * 100)
      : 0;
  const passed = pct >= data.attempt.passing_score;
  const st = attemptStatusLabel(data.attempt.status);

  return (
    <div className="stack-lg">
      <Link href="/results" className="row text-sm secondary" style={{ inlineSize: 'fit-content' }}>
        <ArrowLeft size={15} aria-hidden="true" />
        <span>Kembali ke Riwayat Nilai</span>
      </Link>

      <section className="card-dark between" style={{ flexWrap: 'wrap', gap: '1.25rem', padding: '1.75rem' }}>
        <div className="stack-xs">
          <div className="row-wrap" style={{ gap: '0.5rem' }}>
            <StatusPill label={st.label} tone={st.tone} />
            <span className="text-sm muted">{data.attempt.class_name}</span>
          </div>
          <h1 style={{ fontSize: 'clamp(1.5rem, 2.5vw, 2.1rem)', color: 'var(--ink-on-dark)' }}>
            {data.attempt.exam_title}
          </h1>
          <p className="text-xs muted">Dikumpulkan: {formatDateTime(data.attempt.submitted_at)}</p>
        </div>

        <div className="row" style={{ gap: '1.5rem' }}>
          <div style={{ textAlign: 'end' }}>
            <div className="font-display" style={{ fontSize: '2.75rem', lineHeight: 1, color: passed ? 'var(--accent-sky)' : '#FCA5A5' }}>
              {pct}%
            </div>
            <div className="text-xs mono muted" style={{ marginBlockStart: '0.25rem' }}>
              {data.attempt.total_score} / {data.attempt.max_score} poin
            </div>
          </div>
        </div>
      </section>

      {data.attempt.status === 'submitted' ? (
        <div className="alert alert-amber">
          <span>
            Skor pilihan ganda Anda sudah terhitung otomatis. Jawaban esai sedang menunggu koreksi guru
            sebelum nilai akhir ditetapkan.
          </span>
        </div>
      ) : null}

      <div className="stack">
        {data.questions.map((q, idx) => (
          <article key={q.id} className="card stack-sm">
            <div className="between" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
              <div className="row-wrap" style={{ gap: '0.45rem' }}>
                <StatusPill label={`Soal ${idx + 1}`} tone="dark" />
                <StatusPill label={q.type === 'mcq' ? 'Pilihan Ganda' : 'Esai'} tone={q.type === 'mcq' ? 'blue' : 'amber'} />
              </div>
              {q.type === 'mcq' ? (
                q.answer.is_correct ? (
                  <span className="row text-sm" style={{ color: 'var(--accent-teal-ink)', fontWeight: 600, gap: '0.35rem' }}>
                    <CheckCircle2 size={16} aria-hidden="true" />+{q.points} poin
                  </span>
                ) : (
                  <span className="row text-sm" style={{ color: 'var(--accent-rust-ink)', fontWeight: 600, gap: '0.35rem' }}>
                    <XCircle size={16} aria-hidden="true" />0 / {q.points} poin
                  </span>
                )
              ) : (
                <span className="mono text-sm" style={{ fontWeight: 600 }}>
                  {q.answer.points_awarded !== null && q.answer.points_awarded !== undefined
                    ? `${q.answer.points_awarded} / ${q.points} poin`
                    : 'Menunggu koreksi'}
                </span>
              )}
            </div>

            <h2 className="font-sans-heading" style={{ fontSize: '1.03rem', fontWeight: 600 }}>
              {q.prompt}
            </h2>

            {q.type === 'mcq' ? (
              <div className="stack-xs">
                {q.options.map((opt, optIdx) => {
                  const isChosen = q.answer.selected_option === optIdx;
                  const isKey = q.correct_option === optIdx;
                  return (
                    <div
                      key={optIdx}
                      className="row text-sm"
                      style={{
                        padding: '0.6rem 0.85rem',
                        borderRadius: '10px',
                        border: '1px solid',
                        borderColor: isKey
                          ? 'var(--accent-teal)'
                          : isChosen
                          ? 'var(--accent-rust)'
                          : 'var(--border-subtle)',
                        background: isKey
                          ? 'var(--accent-teal-soft)'
                          : isChosen
                          ? 'var(--accent-rust-soft)'
                          : 'transparent',
                      }}
                    >
                      <strong className="mono">{'ABCDEF'[optIdx]}.</strong>
                      <span>{opt}</span>
                      {isKey ? <span className="push text-xs" style={{ fontWeight: 600 }}>Kunci Benar</span> : null}
                      {isChosen && !isKey ? <span className="push text-xs" style={{ fontWeight: 600 }}>Jawaban Anda</span> : null}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="card-subtle stack-xs">
                <span className="text-xs muted" style={{ fontWeight: 600 }}>Jawaban Anda:</span>
                <p className="text-sm">{q.answer.essay_text || '(Kosong)'}</p>
              </div>
            )}

            {q.explanation ? (
              <div className="alert alert-teal text-sm">
                <span>
                  <strong>Pembahasan:</strong> {q.explanation}
                </span>
              </div>
            ) : null}

            {q.answer.teacher_feedback ? (
              <div className="alert alert-blue text-sm">
                <MessageSquare size={16} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                <span>
                  <strong>Umpan Balik Guru:</strong> {q.answer.teacher_feedback}
                </span>
              </div>
            ) : null}
          </article>
        ))}
      </div>
    </div>
  );
}
