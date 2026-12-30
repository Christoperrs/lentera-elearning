'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  Send,
  ShieldCheck,
  Square,
} from 'lucide-react';
import { AvatarBadge } from './AvatarBadge';
import { ModalDialog } from './ModalDialog';
import { StatusPill } from './StatusPill';
import { formatCountdown, formatTimeOnly } from '@/lib/format';
import type { AvatarTone } from '@/lib/types';

interface LiveExamSummary {
  id: string;
  title: string;
  class_name: string;
  status: string;
}

interface ProctorEvent {
  id: string;
  event_type: string;
  message: string;
  acknowledged: number;
  created_at: string;
}

interface Participant {
  id: string;
  student_id: string;
  student_name: string;
  student_email: string;
  avatar_tone: AvatarTone;
  status: string;
  proctor_status: 'ok' | 'flagged' | 'dismissed';
  answered_count: number;
  total_score: number;
  max_score: number;
  last_active_at: string;
  events: ProctorEvent[];
}

interface LiveFeed {
  exam: {
    id: string;
    title: string;
    class_name: string;
    status: string;
    question_count: number;
    enrolled_count: number;
    duration_minutes: number;
    extra_minutes: number;
    remaining_seconds: number;
  };
  summary: {
    writing: number;
    finished: number;
    flagged: number;
    not_started: number;
  };
  participants: Participant[];
  not_started: Array<{ id: string; name: string; avatar_tone: AvatarTone }>;
}

export function LiveProctorClient() {
  const [liveExams, setLiveExams] = useState<LiveExamSummary[]>([]);
  const [selectedExamId, setSelectedExamId] = useState('');
  const [feed, setFeed] = useState<LiveFeed | null>(null);
  const [selectedAttemptId, setSelectedAttemptId] = useState('');
  const [warningMsg, setWarningMsg] = useState('');
  const [loading, setLoading] = useState(true);
  const [endOpen, setEndOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [countdown, setCountdown] = useState(0);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? '' : c)), 2500);
  };

  useEffect(() => {
    fetch('/api/exams?status=live', { cache: 'no-store' })
      .then((r) => r.json())
      .then((json) => {
        const list = json.exams || [];
        setLiveExams(list);
        if (list.length) setSelectedExamId(list[0].id);
        setLoading(false);
      });
  }, []);

  const loadFeed = async (examId: string) => {
    if (!examId) return;
    const res = await fetch(`/api/exams/${examId}/live`, { cache: 'no-store' });
    if (!res.ok) return;
    const json = (await res.json()) as LiveFeed;
    setFeed(json);
    setCountdown(json.exam.remaining_seconds);
    setSelectedAttemptId((prev) => {
      if (prev && json.participants.some((p) => p.id === prev)) return prev;
      return json.participants[0]?.id || '';
    });
  };

  useEffect(() => {
    if (!selectedExamId) return;
    loadFeed(selectedExamId);
    const poll = setInterval(() => loadFeed(selectedExamId), 3000);
    return () => clearInterval(poll);
  }, [selectedExamId]);

  useEffect(() => {
    const tick = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(tick);
  }, []);

  const extendTime = async () => {
    if (!selectedExamId) return;
    const res = await fetch(`/api/exams/${selectedExamId}/extend`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ minutes: 10 }),
    });
    if (res.ok) {
      flash('Waktu ujian ditambah +10 menit untuk semua siswa.');
      await loadFeed(selectedExamId);
    }
  };

  const endExam = async () => {
    if (!selectedExamId) return;
    const res = await fetch(`/api/exams/${selectedExamId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'closed' }),
    });
    if (res.ok) {
      setEndOpen(false);
      flash('Ujian telah diakhiri.');
      const listRes = await fetch('/api/exams?status=live', { cache: 'no-store' });
      const listJson = await listRes.json();
      setLiveExams(listJson.exams || []);
      setSelectedExamId(listJson.exams?.[0]?.id || '');
      setFeed(null);
    }
  };

  const sendWarning = async (attemptId: string, customText?: string) => {
    const message = customText || warningMsg.trim() || 'Mohon tetap fokus pada tab ujian dan tidak membuka jendela lain.';
    const res = await fetch(`/api/attempts/${attemptId}/event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event_type: 'teacher_warning', message }),
    });
    if (res.ok) {
      setWarningMsg('');
      flash('Peringatan dikirim ke layar siswa.');
      await loadFeed(selectedExamId);
    }
  };

  const dismissFlag = async (attemptId: string) => {
    const res = await fetch(`/api/attempts/${attemptId}/event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event_type: 'dismissed' }),
    });
    if (res.ok) {
      flash('Status siswa ditandai aman.');
      await loadFeed(selectedExamId);
    }
  };

  if (loading) {
    return (
      <div className="card" style={{ padding: '2rem', textAlign: 'center' }}>
        <p className="muted">Memuat ruang pengawasan live...</p>
      </div>
    );
  }

  if (liveExams.length === 0) {
    return (
      <div className="stack-lg">
        <header className="page-head" style={{ marginBlockEnd: 0 }}>
          <div>
            <h1>Pengawasan Ujian Live</h1>
            <p>Pantau aktivitas siswa secara langsung saat ujian berlangsung.</p>
          </div>
        </header>
        <div className="card stack" style={{ padding: '2.5rem', textAlign: 'center', justifyItems: 'center' }}>
          <p className="secondary">Tidak ada ujian berstatus Live saat ini.</p>
          <Link href="/exams" className="btn btn-primary">
            Buka Daftar Ujian untuk Memulai
          </Link>
        </div>
      </div>
    );
  }

  const activeParticipant = feed?.participants.find((p) => p.id === selectedAttemptId) || null;

  return (
    <div className="stack-lg">
      <header className="page-head" style={{ marginBlockEnd: 0 }}>
        <div>
          <div className="row" style={{ gap: '0.5rem', marginBlockEnd: '0.25rem' }}>
            <StatusPill label="Sedang Dipantau" tone="blue" />
            {feed ? <span className="text-sm muted">{feed.exam.class_name}</span> : null}
          </div>
          <h1>{feed?.exam.title || 'Pengawasan Ujian Live'}</h1>
        </div>

        <div className="row-wrap">
          {liveExams.length > 1 ? (
            <select
              className="select"
              style={{ inlineSize: 'auto' }}
              value={selectedExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
            >
              {liveExams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.title}
                </option>
              ))}
            </select>
          ) : null}

          <span className="btn mono" style={{ cursor: 'default' }}>
            <Clock size={16} aria-hidden="true" />
            <span>{formatCountdown(countdown)}</span>
          </span>
          <button type="button" className="btn btn-soft" onClick={extendTime}>
            +10 Menit
          </button>
          <button type="button" className="btn btn-rust" onClick={() => setEndOpen(true)}>
            <Square size={14} aria-hidden="true" />
            <span>Akhiri Ujian</span>
          </button>
        </div>
      </header>

      {feed ? (
        <>
          <div className="row-wrap" style={{ gap: '2rem' }}>
            <div>
              <strong className="font-display" style={{ fontSize: '2.2rem', marginInlineEnd: '0.4rem' }}>
                {feed.summary.writing}
              </strong>
              <span className="secondary">sedang mengerjakan</span>
            </div>
            <div>
              <strong className="font-display" style={{ fontSize: '2.2rem', marginInlineEnd: '0.4rem' }}>
                {feed.summary.finished}
              </strong>
              <span className="secondary">selesai</span>
            </div>
            <div>
              <strong
                className="font-display"
                style={{
                  fontSize: '2.2rem',
                  marginInlineEnd: '0.4rem',
                  color: feed.summary.flagged > 0 ? 'var(--accent-rust)' : 'inherit',
                }}
              >
                {feed.summary.flagged}
              </strong>
              <span className="secondary">perlu perhatian</span>
            </div>
            <div>
              <strong className="font-display" style={{ fontSize: '2.2rem', marginInlineEnd: '0.4rem' }}>
                {feed.summary.not_started}
              </strong>
              <span className="secondary">belum mulai</span>
            </div>
          </div>

          <div className="grid-proctor">
            <div className="stack">
              <div className="grid-students">
                {feed.participants.map((p) => {
                  const statusTone =
                    p.proctor_status === 'flagged'
                      ? 'rust'
                      : p.status === 'submitted' || p.status === 'graded'
                      ? 'teal'
                      : 'blue';
                  const statusText =
                    p.proctor_status === 'flagged'
                      ? 'Perlu Perhatian'
                      : p.proctor_status === 'dismissed'
                      ? 'Aman (Ditinjau)'
                      : p.status === 'submitted' || p.status === 'graded'
                      ? 'Selesai'
                      : 'Mengerjakan';
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className="student-card"
                      data-proctor={p.proctor_status}
                      aria-pressed={p.id === selectedAttemptId}
                      onClick={() => setSelectedAttemptId(p.id)}
                    >
                      <div className="between">
                        <AvatarBadge name={p.student_name} tone={p.avatar_tone} size="lg" />
                        <StatusPill label={statusText} tone={statusTone} />
                      </div>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '1rem' }}>{p.student_name}</div>
                        <div className="text-xs muted">
                          {p.answered_count} dari {feed.exam.question_count} soal terjawab
                        </div>
                      </div>
                      <div className="meter">
                        <i
                          style={{
                            width: `${feed.exam.question_count ? (p.answered_count / feed.exam.question_count) * 100 : 0}%`,
                          }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>

              {feed.not_started.length > 0 ? (
                <div className="card stack-xs">
                  <h2 style={{ fontSize: '1rem' }}>Belum Memulai ({feed.not_started.length})</h2>
                  <div className="row-wrap">
                    {feed.not_started.map((stu) => (
                      <span key={stu.id} className="pill pill-muted">
                        <AvatarBadge name={stu.name} tone={stu.avatar_tone} size="sm" />
                        {stu.name}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            <aside className="card-dark stack" style={{ position: 'sticky', insetBlockStart: '88px' }}>
              {activeParticipant ? (
                <>
                  <div className="between">
                    <div className="row">
                      <AvatarBadge
                        name={activeParticipant.student_name}
                        tone={activeParticipant.avatar_tone}
                        size="md"
                      />
                      <div>
                        <h2 style={{ fontSize: '1.15rem', color: 'var(--ink-on-dark)' }}>
                          {activeParticipant.student_name}
                        </h2>
                        <span className="text-xs muted">{activeParticipant.student_email}</span>
                      </div>
                    </div>
                  </div>

                  <div className="insight-item" style={{ gap: '0.6rem' }}>
                    <div className="row text-sm" style={{ fontWeight: 600 }}>
                      <AlertTriangle size={15} color="#FCA5A5" aria-hidden="true" />
                      <span>Log Aktivitas Pengawasan</span>
                    </div>
                    {activeParticipant.events.length === 0 ? (
                      <p className="text-xs muted">Tidak ada catatan aktivitas mencurigakan.</p>
                    ) : (
                      <ul className="stack-xs">
                        {activeParticipant.events.map((ev) => (
                          <li
                            key={ev.id}
                            className="between text-xs"
                            style={{ gap: '0.5rem', alignItems: 'flex-start' }}
                          >
                            <span style={{ color: ev.event_type === 'teacher_warning' ? '#FCD34D' : 'var(--ink-on-dark)' }}>
                              {ev.event_type === 'teacher_warning' ? '⚠ ' : '• '}
                              {ev.message}
                            </span>
                            <time className="mono muted" style={{ flexShrink: 0 }}>
                              {formatTimeOnly(ev.created_at)}
                            </time>
                          </li>
                        ))}
                      </ul>
                    )}
                    <p className="text-xs muted">Sistem hanya mencatat kejadian. Keputusan akhir berada di tangan guru.</p>
                  </div>

                  <div className="stack-xs">
                    <label htmlFor="warn-input" className="text-xs muted">
                      Kirim peringatan langsung ke layar siswa
                    </label>
                    <input
                      id="warn-input"
                      className="input"
                      style={{
                        background: 'var(--surface-dark-elev)',
                        color: 'var(--ink-on-dark)',
                        borderColor: 'rgba(255,255,255,0.18)',
                      }}
                      value={warningMsg}
                      onChange={(e) => setWarningMsg(e.target.value)}
                      placeholder="Mohon tetap fokus pada ujian..."
                    />
                    <div className="row-wrap" style={{ marginBlockStart: '0.35rem' }}>
                      <button
                        type="button"
                        className="btn btn-amber btn-sm"
                        style={{ flex: 1 }}
                        onClick={() => sendWarning(activeParticipant.id)}
                      >
                        <Send size={14} aria-hidden="true" />
                        <span>Kirim Peringatan</span>
                      </button>
                      {activeParticipant.proctor_status === 'flagged' ? (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          style={{ flex: 1 }}
                          onClick={() => dismissFlag(activeParticipant.id)}
                        >
                          <ShieldCheck size={14} aria-hidden="true" />
                          <span>Tandai Aman</span>
                        </button>
                      ) : null}
                    </div>
                  </div>
                </>
              ) : (
                <p className="muted text-sm">Pilih salah satu peserta di samping untuk melihat rincian.</p>
              )}
            </aside>
          </div>
        </>
      ) : null}

      <ModalDialog open={endOpen} title="Akhiri Sesi Ujian Live?" onClose={() => setEndOpen(false)}>
        <div className="dialog-body">
          <p className="secondary text-sm">
            Setelah diakhiri, status ujian berubah menjadi <strong>Selesai</strong> dan siswa tidak
            dapat memulai sesi baru. Anda tetap dapat mengoreksi esai dan melihat analitik nilai.
          </p>
          <div className="dialog-foot" style={{ margin: '0 -1.4rem -1.35rem' }}>
            <button type="button" className="btn btn-soft" autoFocus onClick={() => setEndOpen(false)}>
              Batal
            </button>
            <button type="button" className="btn btn-rust" onClick={endExam}>
              Ya, Akhiri Ujian
            </button>
          </div>
        </div>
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
