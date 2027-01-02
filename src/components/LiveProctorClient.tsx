'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Send,
  Square,
} from 'lucide-react';
import { AvatarBadge } from './AvatarBadge';
import { ModalDialog } from './ModalDialog';
import { formatCountdown, formatTimeOnly, getInitials } from '@/lib/format';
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
      <div className="stack view-rise">
        <header className="page-head" style={{ marginBlockEnd: 0 }}>
          <div>
            <h1>Pengawasan Ujian Live</h1>
            <p>Pantau aktivitas siswa secara langsung saat ujian berlangsung.</p>
          </div>
        </header>
        <div className="card stack" style={{ padding: '2.5rem', textAlign: 'center', justifyItems: 'center' }}>
          <p className="muted">Tidak ada ujian berstatus Live saat ini.</p>
          <Link href="/exams" className="btn btn-dark">
            Buka Daftar Ujian untuk Memulai
          </Link>
        </div>
      </div>
    );
  }

  const activeParticipant = feed?.participants.find((p) => p.id === selectedAttemptId) || null;

  return (
    <div className="stack view-rise">
      <header className="page-head" style={{ marginBlockEnd: 0 }}>
        <div>
          <h1>{feed?.exam.title || 'Pengawasan Ujian Live'}</h1>
          <p>{feed ? `${feed.exam.class_name} · Pemantauan langsung real-time` : 'Memuat...'}</p>
        </div>

        <div className="row-wrap">
          {liveExams.length > 1 ? (
            <select
              className="select"
              style={{ inlineSize: 'auto', background: '#fff' }}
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

          <span className="btn tabular" style={{ cursor: 'default' }}>
            <Clock size={18} strokeWidth={1.65} aria-hidden="true" />
            <span>{formatCountdown(countdown)}</span>
          </span>
          <button type="button" className="btn" onClick={extendTime}>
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
          <div className="live-numbers">
            <span>
              <b>{feed.summary.writing}</b>mengerjakan
            </span>
            <span>
              <b>{feed.summary.finished}</b>selesai
            </span>
            <span>
              <b style={{ color: feed.summary.flagged > 0 ? 'var(--accent-rust-solid)' : 'inherit' }}>
                {feed.summary.flagged}
              </b>
              perlu perhatian
            </span>
            <span>
              <b>{feed.summary.not_started}</b>belum mulai
            </span>
          </div>

          <div className="grid-proctor">
            <div className="stack">
              <div className="grid-students">
                {feed.participants.map((p) => {
                  const statusText =
                    p.proctor_status === 'flagged'
                      ? 'Perlu perhatian'
                      : p.proctor_status === 'dismissed'
                      ? 'Aman'
                      : p.status === 'submitted' || p.status === 'graded'
                      ? 'Selesai'
                      : 'Sesuai jadwal';
                  const safeTone = ['teal', 'amber', 'rust', 'blue'].includes(p.avatar_tone)
                    ? p.avatar_tone
                    : 'teal';
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className="student-card"
                      data-proctor={p.proctor_status}
                      aria-pressed={p.id === selectedAttemptId}
                      onClick={() => setSelectedAttemptId(p.id)}
                    >
                      <span className={`student-photo-tile tone-${safeTone}`} aria-hidden="true">
                        {getInitials(p.student_name)}
                      </span>
                      <span className="pill student-badge">{statusText}</span>
                      <span className="between" style={{ fontSize: 16, marginBlockStart: 2, paddingInline: 4 }}>
                        <span style={{ fontWeight: 400 }}>{p.student_name}</span>
                        <span className="muted tabular" style={{ fontSize: 14 }}>
                          {p.answered_count} dari {feed.exam.question_count}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>

              {feed.not_started.length > 0 ? (
                <div className="card stack-sm">
                  <h2 style={{ fontSize: 16 }}>Belum Memulai ({feed.not_started.length})</h2>
                  <div className="row-wrap">
                    {feed.not_started.map((stu) => (
                      <span key={stu.id} className="pill pill-muted">
                        <AvatarBadge name={stu.name} tone={stu.avatar_tone} size="sm" />
                        <span>{stu.name}</span>
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            <aside className="card-dark proctor-detail">
              {activeParticipant ? (
                <>
                  <div
                    className={`student-photo-banner tone-${
                      ['teal', 'amber', 'rust', 'blue'].includes(activeParticipant.avatar_tone)
                        ? activeParticipant.avatar_tone
                        : 'teal'
                    }`}
                    aria-hidden="true"
                  >
                    {getInitials(activeParticipant.student_name)}
                  </div>
                  <div>
                    <h2 style={{ fontSize: 20, color: '#ffffff' }}>
                      {activeParticipant.student_name}
                    </h2>
                    <span className="text-xs muted">{activeParticipant.student_email}</span>
                  </div>

                  <div className="proctor-notes">
                    <h3 style={{ fontSize: 16, fontWeight: 500, color: '#ffffff' }}>
                      Catatan aktivitas sistem
                    </h3>
                    <ul>
                      {activeParticipant.events.length === 0 ? (
                        <li>
                          <span>Tidak ada aktivitas mencurigakan</span>
                        </li>
                      ) : (
                        activeParticipant.events.map((ev) => (
                          <li
                            key={ev.id}
                            className={ev.event_type === 'teacher_warning' ? 'is-warning' : undefined}
                          >
                            <span>{ev.message}</span>
                            <time>{formatTimeOnly(ev.created_at)}</time>
                          </li>
                        ))
                      )}
                    </ul>
                    <p>Sistem hanya memberi catatan. Keputusan akhir berada di tangan guru.</p>
                  </div>

                  <div className="stack-xs">
                    <label htmlFor="warn-input" className="text-xs muted">
                      Pesan peringatan ke layar siswa
                    </label>
                    <input
                      id="warn-input"
                      className="input"
                      style={{
                        background: '#262626',
                        color: '#ffffff',
                        borderColor: 'rgba(255,255,255,0.1)',
                      }}
                      value={warningMsg}
                      onChange={(e) => setWarningMsg(e.target.value)}
                      placeholder="Mohon tetap fokus pada ujian..."
                    />
                  </div>

                  <button
                    type="button"
                    className="btn btn-white"
                    onClick={() => sendWarning(activeParticipant.id)}
                  >
                    <Send size={15} aria-hidden="true" />
                    <span>Kirim peringatan</span>
                  </button>

                  {activeParticipant.proctor_status === 'flagged' ? (
                    <button
                      type="button"
                      className="btn btn-good"
                      onClick={() => dismissFlag(activeParticipant.id)}
                    >
                      <Check size={16} aria-hidden="true" />
                      <span>Semua aman, tandai</span>
                    </button>
                  ) : activeParticipant.proctor_status === 'dismissed' ? (
                    <span className="btn btn-good" style={{ cursor: 'default' }}>
                      <Check size={16} aria-hidden="true" />
                      <span>Ditandai aman</span>
                    </span>
                  ) : null}
                </>
              ) : (
                <p className="muted text-sm">Pilih peserta di samping untuk melihat rincian.</p>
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
          <div className="dialog-foot" style={{ margin: '0 -24px -22px' }}>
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
          <Check size={16} color="var(--blue-pop)" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      ) : null}
    </div>
  );
}
