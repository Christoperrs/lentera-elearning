'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Flag,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { StatusPill } from './StatusPill';
import { formatCountdown } from '@/lib/format';
import type { QuestionType } from '@/lib/types';

interface ExamMeta {
  id: string;
  class_name: string;
  title: string;
  description: string;
  duration_minutes: number;
  extra_minutes: number;
  passing_score: number;
  status: string;
  question_count: number;
  total_points: number;
}

interface RunnerQuestion {
  id: string;
  order_index: number;
  type: QuestionType;
  difficulty: string;
  prompt: string;
  options: string[];
  points: number;
  answer: {
    selected_option: number | null;
    essay_text: string;
    flagged: boolean;
  };
}

interface WarningItem {
  id: string;
  message: string;
  created_at: string;
}

interface AnswerSnapshot {
  question_id: string;
  selected_option: number | null;
  essay_text: string;
  flagged: boolean;
}

const storageKey = (attId: string) => `lentera_attempt_${attId}`;

export function ExamRunnerClient({ examId }: { examId: string }) {
  const router = useRouter();
  const [phase, setPhase] = useState<'loading' | 'briefing' | 'active' | 'error'>('loading');
  const [exam, setExam] = useState<ExamMeta | null>(null);
  const [attemptId, setAttemptId] = useState('');
  const [questions, setQuestions] = useState<RunnerQuestion[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'offline'>('idle');
  const [warnings, setWarnings] = useState<WarningItem[]>([]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const dirtyRef = useRef<Map<string, AnswerSnapshot>>(new Map());
  const questionsRef = useRef<RunnerQuestion[]>([]);
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const submittedRef = useRef(false);
  const idempotencyKeyRef = useRef<string>('');

  useEffect(() => {
    questionsRef.current = questions;
  }, [questions]);

  const flushBatch = useCallback(async (targetAttemptId: string) => {
    if (dirtyRef.current.size === 0 || submittedRef.current) return;
    const batch = Array.from(dirtyRef.current.values());
    dirtyRef.current.clear();
    setSaveState('saving');
    try {
      const res = await fetch(`/api/attempts/${targetAttemptId}/answers/batch`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: batch }),
      });
      if (!res.ok) throw new Error('HTTP error');
      setSaveState('saved');
    } catch {
      // Re-queue failed items for retry without losing student work
      batch.forEach((item) => {
        if (!dirtyRef.current.has(item.question_id)) dirtyRef.current.set(item.question_id, item);
      });
      setSaveState('offline');
    }
  }, []);

  const scheduleFlush = useCallback(
    (targetAttemptId: string, snap: AnswerSnapshot) => {
      dirtyRef.current.set(snap.question_id, snap);
      // Instant localStorage safety net
      try {
        const all = Object.fromEntries(
          questionsRef.current.map((q) => [
            q.id,
            q.id === snap.question_id ? snap : {
              question_id: q.id,
              selected_option: q.answer.selected_option,
              essay_text: q.answer.essay_text,
              flagged: q.answer.flagged,
            },
          ])
        );
        localStorage.setItem(storageKey(targetAttemptId), JSON.stringify(all));
      } catch {
        // ignore quota issues
      }

      if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
      flushTimerRef.current = setTimeout(() => {
        flushBatch(targetAttemptId);
      }, 1500);
    },
    [flushBatch]
  );

  const loadAttempt = useCallback(
    async (attId: string) => {
      const res = await fetch(`/api/attempts/${attId}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Gagal memuat sesi ujian.');
        setPhase('error');
        return;
      }
      if (json.attempt.status !== 'in_progress') {
        router.replace(`/results/${attId}`);
        return;
      }

      // Restore any unsaved localStorage answers seamlessly
      let loadedQs = (json.questions || []) as RunnerQuestion[];
      try {
        const raw = localStorage.getItem(storageKey(attId));
        if (raw) {
          const cached = JSON.parse(raw) as Record<string, AnswerSnapshot>;
          loadedQs = loadedQs.map((q) => {
            const loc = cached[q.id];
            if (!loc) return q;
            const serverEmpty = q.answer.selected_option === null && !q.answer.essay_text;
            const locFilled = loc.selected_option !== null || Boolean(loc.essay_text);
            if (serverEmpty && locFilled) {
              dirtyRef.current.set(q.id, loc);
              return {
                ...q,
                answer: {
                  selected_option: loc.selected_option,
                  essay_text: loc.essay_text,
                  flagged: loc.flagged,
                },
              };
            }
            return q;
          });
        }
      } catch {
        // ignore
      }

      idempotencyKeyRef.current = `${attId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setAttemptId(attId);
      setQuestions(loadedQs);
      setRemaining(json.attempt.remaining_seconds);
      setWarnings(json.warnings || []);
      setPhase('active');
    },
    [router]
  );

  useEffect(() => {
    fetch(`/api/exams/${examId}`, { cache: 'no-store' })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || 'Ujian tidak tersedia.');
          setPhase('error');
          return;
        }
        setExam(json.exam);
        if (json.attempt?.status === 'submitted' || json.attempt?.status === 'graded') {
          router.replace(`/results/${json.attempt.id}`);
          return;
        }
        if (json.attempt?.status === 'in_progress') {
          await loadAttempt(json.attempt.id);
          return;
        }
        setPhase('briefing');
      })
      .catch(() => {
        setError('Tidak dapat terhubung ke server.');
        setPhase('error');
      });
  }, [examId, loadAttempt, router]);

  const startExam = async () => {
    setError('');
    const res = await fetch(`/api/exams/${examId}/start`, { method: 'POST' });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || 'Gagal memulai ujian.');
      return;
    }
    await loadAttempt(json.attemptId);
  };

  // High-concurrency resilient submit with full snapshot + exponential backoff retries
  const handleSubmit = useCallback(
    async (withJitter = false) => {
      if (!attemptId || submittedRef.current) return;
      submittedRef.current = true;
      setSubmitting(true);
      setError('');

      if (flushTimerRef.current) clearTimeout(flushTimerRef.current);

      if (withJitter) {
        // Spread auto-submit thundering herd across 0–2500ms
        await new Promise((r) => setTimeout(r, Math.floor(Math.random() * 2500)));
      }

      const fullSnapshot: AnswerSnapshot[] = questionsRef.current.map((q) => ({
        question_id: q.id,
        selected_option: q.answer.selected_option,
        essay_text: q.answer.essay_text,
        flagged: q.answer.flagged,
      }));

      for (let attempt = 0; attempt < 4; attempt++) {
        try {
          const res = await fetch(`/api/attempts/${attemptId}/submit`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              answers: fullSnapshot,
              idempotency_key: idempotencyKeyRef.current,
            }),
          });
          if (res.ok) {
            try {
              localStorage.removeItem(storageKey(attemptId));
            } catch {
              // ignore
            }
            router.replace(`/results/${attemptId}`);
            return;
          }
          if (res.status < 500 && res.status !== 429) {
            const j = await res.json().catch(() => ({}));
            setError(j.error || 'Gagal mengirim jawaban.');
            submittedRef.current = false;
            setSubmitting(false);
            return;
          }
        } catch {
          // retry network glitch
        }
        await new Promise((r) => setTimeout(r, 400 * Math.pow(2, attempt) + Math.floor(Math.random() * 300)));
      }

      setError('Koneksi ke server terputus. Jawaban Anda aman tersimpan di browser — silakan klik Kumpulkan ulang.');
      submittedRef.current = false;
      setSubmitting(false);
    },
    [attemptId, router]
  );

  // Countdown tick (triggers jittered auto-submit at 00:00)
  useEffect(() => {
    if (phase !== 'active') return;
    const t = setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(t);
          handleSubmit(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [phase, handleSubmit]);

  // Ultra-lightweight /sync heartbeat every 10s + jitter
  useEffect(() => {
    if (phase !== 'active' || !attemptId) return;
    const intervalMs = 9000 + Math.floor(Math.random() * 2500);
    const poll = setInterval(async () => {
      if (dirtyRef.current.size > 0) flushBatch(attemptId);
      const res = await fetch(`/api/attempts/${attemptId}/sync`, { cache: 'no-store' }).catch(() => null);
      if (!res || !res.ok) return;
      const json = await res.json();
      if (json.status !== 'in_progress') {
        router.replace(`/results/${attemptId}`);
        return;
      }
      setRemaining(json.remaining_seconds);
      setWarnings(json.warnings || []);
    }, intervalMs);
    return () => clearInterval(poll);
  }, [phase, attemptId, router, flushBatch]);

  // Proctoring listeners
  useEffect(() => {
    if (phase !== 'active' || !attemptId) return;
    const reportEvent = (event_type: string, message: string) => {
      fetch(`/api/attempts/${attemptId}/event`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event_type, message }),
      }).catch(() => {});
    };
    const onVisibility = () => {
      if (document.hidden) reportEvent('tab_switch', 'Siswa berpindah tab saat mengerjakan ujian');
    };
    const onCopy = () => {
      reportEvent('copy_attempt', 'Siswa menyalin teks dari halaman ujian');
    };
    document.addEventListener('visibilitychange', onVisibility);
    document.addEventListener('copy', onCopy);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('copy', onCopy);
    };
  }, [phase, attemptId]);

  const selectOption = (q: RunnerQuestion, optIdx: number) => {
    const nextSnap: AnswerSnapshot = {
      question_id: q.id,
      selected_option: optIdx,
      essay_text: q.answer.essay_text,
      flagged: q.answer.flagged,
    };
    setQuestions((prev) =>
      prev.map((item) => (item.id === q.id ? { ...item, answer: { ...item.answer, selected_option: optIdx } } : item))
    );
    scheduleFlush(attemptId, nextSnap);
  };

  const changeEssay = (q: RunnerQuestion, text: string) => {
    const nextSnap: AnswerSnapshot = {
      question_id: q.id,
      selected_option: q.answer.selected_option,
      essay_text: text,
      flagged: q.answer.flagged,
    };
    setQuestions((prev) =>
      prev.map((item) => (item.id === q.id ? { ...item, answer: { ...item.answer, essay_text: text } } : item))
    );
    scheduleFlush(attemptId, nextSnap);
  };

  const toggleFlag = (q: RunnerQuestion) => {
    const next = !q.answer.flagged;
    const nextSnap: AnswerSnapshot = {
      question_id: q.id,
      selected_option: q.answer.selected_option,
      essay_text: q.answer.essay_text,
      flagged: next,
    };
    setQuestions((prev) =>
      prev.map((item) => (item.id === q.id ? { ...item, answer: { ...item.answer, flagged: next } } : item))
    );
    scheduleFlush(attemptId, nextSnap);
  };

  const switchQuestion = (nextIndex: number) => {
    if (attemptId && dirtyRef.current.size > 0) flushBatch(attemptId);
    setActiveIdx(nextIndex);
  };

  const ackWarning = async (eventId: string) => {
    setWarnings((prev) => prev.filter((w) => w.id !== eventId));
    await fetch(`/api/attempts/${attemptId}/event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event_type: 'ack_warning', event_id: eventId }),
    });
  };

  if (phase === 'loading') {
    return (
      <div className="container page-shell">
        <div className="card" style={{ padding: '2rem', textAlign: 'center' }}>
          <p className="muted">Menyiapkan ruang ujian...</p>
        </div>
      </div>
    );
  }

  if (phase === 'error') {
    return (
      <div className="container page-shell stack">
        <div className="alert alert-rust">{error}</div>
        <Link href="/dashboard" className="btn btn-soft" style={{ inlineSize: 'fit-content' }}>
          Kembali ke Beranda
        </Link>
      </div>
    );
  }

  if (phase === 'briefing' && exam) {
    return (
      <div className="container page-shell" style={{ maxInlineSize: '680px' }}>
        <div className="card stack-lg" style={{ padding: '2.2rem' }}>
          <div className="stack-xs">
            <StatusPill label={exam.class_name} tone="teal" />
            <h1 style={{ fontSize: 'clamp(1.6rem, 3vw, 2.2rem)' }}>{exam.title}</h1>
            <p className="secondary">{exam.description || 'Kerjakan seluruh soal dengan jujur dan teliti.'}</p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem' }}>
            <div className="card-subtle stack-xs">
              <span className="text-xs muted">Durasi</span>
              <strong className="mono" style={{ fontSize: '1.25rem' }}>
                {exam.duration_minutes + exam.extra_minutes} mnt
              </strong>
            </div>
            <div className="card-subtle stack-xs">
              <span className="text-xs muted">Jumlah Soal</span>
              <strong className="mono" style={{ fontSize: '1.25rem' }}>
                {exam.question_count}
              </strong>
            </div>
            <div className="card-subtle stack-xs">
              <span className="text-xs muted">KKM</span>
              <strong className="mono" style={{ fontSize: '1.25rem' }}>
                {exam.passing_score}%
              </strong>
            </div>
          </div>

          <div className="alert alert-amber">
            <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            <div className="text-sm">
              <strong>Aturan &amp; Keamanan Ujian:</strong> Jawaban dicadangkan otomatis di perangkat
              dan disinkronkan secara batch ke server. Aktivitas berpindah tab atau menyalin teks
              akan tercatat di panel pengawas guru.
            </div>
          </div>

          {error ? <div className="alert alert-rust">{error}</div> : null}

          <div className="between" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
            <Link href="/dashboard" className="btn btn-soft">
              Kembali
            </Link>
            <button type="button" className="btn btn-primary btn-lg" onClick={startExam}>
              Mulai Ujian Sekarang
            </button>
          </div>
        </div>
      </div>
    );
  }

  const current = questions[activeIdx];
  const answeredCount = questions.filter(
    (q) => q.answer.selected_option !== null || q.answer.essay_text.trim().length > 0
  ).length;

  return (
    <div style={{ minBlockSize: '100dvh', background: 'var(--bg-canvas)' }}>
      <header className="site-header is-wide">
        <div className="header-inner">
          <div style={{ minInlineSize: 0 }}>
            <div className="font-sans-heading truncate" style={{ fontWeight: 700 }}>
              {exam?.title || 'Ruang Ujian'}
            </div>
            <div className="text-xs muted">
              {saveState === 'saving'
                ? 'Menyinkronkan batch...'
                : saveState === 'offline'
                ? 'Tersimpan lokal (menunggu koneksi)'
                : saveState === 'saved'
                ? 'Tersimpan otomatis'
                : `${answeredCount}/${questions.length} terjawab`}
            </div>
          </div>

          <div className="header-actions">
            <span
              className="pill mono"
              style={{
                padding: '0.45rem 0.9rem',
                fontSize: '0.95rem',
                background: remaining < 300 ? 'var(--accent-rust-soft)' : 'var(--surface-dark)',
                color: remaining < 300 ? 'var(--accent-rust-ink)' : 'var(--ink-on-dark)',
              }}
            >
              <Clock size={15} aria-hidden="true" />
              <span>{formatCountdown(remaining)}</span>
            </span>

            <button type="button" className="btn btn-primary btn-sm" onClick={() => setConfirmOpen(true)}>
              <Send size={14} aria-hidden="true" />
              <span>Kumpulkan</span>
            </button>
          </div>
        </div>
      </header>

      <main className="container page-shell stack">
        {error ? <div className="alert alert-rust">{error}</div> : null}

        {warnings.map((w) => (
          <div key={w.id} className="alert alert-rust between" role="alert" style={{ flexWrap: 'wrap' }}>
            <div className="row" style={{ gap: '0.6rem' }}>
              <AlertTriangle size={18} aria-hidden="true" />
              <div>
                <strong>Pesan dari Pengawas:</strong> {w.message}
              </div>
            </div>
            <button type="button" className="btn btn-sm btn-rust" onClick={() => ackWarning(w.id)}>
              Saya Mengerti
            </button>
          </div>
        ))}

        {current ? (
          <div className="grid-runner">
            <aside className="card stack-sm" style={{ position: 'sticky', insetBlockStart: '88px' }}>
              <div className="between">
                <h2 style={{ fontSize: '1rem' }}>Navigasi Soal</h2>
                <span className="mono text-xs muted">
                  {answeredCount}/{questions.length}
                </span>
              </div>

              <div className="q-palette">
                {questions.map((q, idx) => {
                  const isAns = q.answer.selected_option !== null || q.answer.essay_text.trim().length > 0;
                  const cls = [
                    'q-num',
                    idx === activeIdx ? 'is-active' : q.answer.flagged ? 'is-flagged' : isAns ? 'is-answered' : '',
                  ]
                    .filter(Boolean)
                    .join(' ');
                  return (
                    <button key={q.id} type="button" className={cls} onClick={() => switchQuestion(idx)}>
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              <div className="stack-xs text-xs muted" style={{ paddingBlockStart: '0.5rem', borderBlockStart: '1px solid var(--border-subtle)' }}>
                <span>• Biru: sudah dijawab</span>
                <span>• Kuning: ditandai ragu-ragu</span>
              </div>
            </aside>

            <section className="card stack-lg" style={{ padding: 'clamp(1.25rem, 3vw, 2rem)' }}>
              <div className="between" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
                <div className="row-wrap" style={{ gap: '0.45rem' }}>
                  <StatusPill label={`Soal ${activeIdx + 1} dari ${questions.length}`} tone="dark" />
                  <StatusPill label={current.type === 'mcq' ? 'Pilihan Ganda' : 'Esai'} tone={current.type === 'mcq' ? 'blue' : 'amber'} />
                  <span className="mono text-xs muted">{current.points} poin</span>
                </div>
                <button
                  type="button"
                  className={`btn btn-sm ${current.answer.flagged ? 'btn-amber' : 'btn-soft'}`}
                  onClick={() => toggleFlag(current)}
                >
                  <Flag size={14} aria-hidden="true" />
                  <span>{current.answer.flagged ? 'Ditandai Ragu' : 'Tandai Ragu'}</span>
                </button>
              </div>

              <h1 style={{ fontSize: 'clamp(1.15rem, 2.1vw, 1.45rem)', fontFamily: 'var(--font-sans)', lineHeight: 1.55 }}>
                {current.prompt}
              </h1>

              {current.type === 'mcq' ? (
                <div className="stack-sm">
                  {current.options.map((opt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className="option-choice"
                      aria-pressed={current.answer.selected_option === idx}
                      onClick={() => selectOption(current, idx)}
                      style={{ padding: '1rem 1.15rem' }}
                    >
                      <span className="option-letter">{'ABCDEF'[idx]}</span>
                      <span style={{ fontSize: '0.96rem' }}>{opt}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="field">
                  <label htmlFor="runner-essay">Jawaban Uraian Anda</label>
                  <textarea
                    id="runner-essay"
                    className="textarea"
                    style={{ minBlockSize: '190px' }}
                    value={current.answer.essay_text}
                    onChange={(e) => changeEssay(current, e.target.value)}
                    placeholder="Tuliskan penjelasan lengkap Anda di sini..."
                  />
                  <span className="text-xs muted mono">
                    {current.answer.essay_text.trim().split(/\s+/).filter(Boolean).length} kata
                  </span>
                </div>
              )}

              <div className="between" style={{ paddingBlockStart: '1rem', borderBlockStart: '1px solid var(--border-subtle)' }}>
                <button
                  type="button"
                  className="btn btn-soft"
                  disabled={activeIdx === 0}
                  onClick={() => switchQuestion(Math.max(0, activeIdx - 1))}
                >
                  <ArrowLeft size={16} aria-hidden="true" />
                  <span>Sebelumnya</span>
                </button>

                {activeIdx < questions.length - 1 ? (
                  <button
                    type="button"
                    className="btn btn-dark"
                    onClick={() => switchQuestion(Math.min(questions.length - 1, activeIdx + 1))}
                  >
                    <span>Selanjutnya</span>
                    <ArrowRight size={16} aria-hidden="true" />
                  </button>
                ) : (
                  <button type="button" className="btn btn-primary" onClick={() => setConfirmOpen(true)}>
                    <Check size={16} aria-hidden="true" />
                    <span>Selesai &amp; Kumpulkan</span>
                  </button>
                )}
              </div>
            </section>
          </div>
        ) : null}
      </main>

      <ModalDialog open={confirmOpen} title="Kumpulkan Jawaban Ujian?" onClose={() => setConfirmOpen(false)}>
        <div className="dialog-body">
          <p className="secondary text-sm">
            Anda telah menjawab <strong>{answeredCount}</strong> dari <strong>{questions.length}</strong> soal.
            Seluruh jawaban akan dikirim secara atomik dan tidak dapat diubah lagi.
          </p>
          <div className="dialog-foot" style={{ margin: '0 -1.4rem -1.35rem' }}>
            <button type="button" className="btn btn-soft" autoFocus onClick={() => setConfirmOpen(false)}>
              Periksa Lagi
            </button>
            <button type="button" className="btn btn-primary" disabled={submitting} onClick={() => handleSubmit(false)}>
              {submitting ? 'Mengirim...' : 'Ya, Kumpulkan Sekarang'}
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
