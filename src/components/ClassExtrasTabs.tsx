'use client';

import { useEffect, useState } from 'react';
import {
  CalendarCheck,
  Check,
  ClipboardList,
  Download,
  ExternalLink,
  Megaphone,
  MessageSquare,
  Plus,
  Send,
} from 'lucide-react';
import { AvatarBadge } from './AvatarBadge';
import { ModalDialog } from './ModalDialog';
import { StatusPill } from './StatusPill';
import { FormField } from './FormField';
import { formatDateTime, formatShortDate } from '@/lib/format';
import type { AnnouncementItem, AvatarTone, UserRole } from '@/lib/types';

/* ---------- 1. ASSIGNMENTS / PR TAB ---------- */
interface AssignmentRow {
  id: string;
  title: string;
  instructions: string;
  attachment_url: string;
  max_score: number;
  due_at: string | null;
  allow_late: number;
  status: string;
  submission_count?: number;
  pending_grade_count?: number;
  enrolled_count?: number;
  sub_id?: string | null;
  answer_text?: string;
  sub_attachment_url?: string;
  sub_status?: string | null;
  score?: number | null;
  teacher_feedback?: string;
  submitted_at?: string | null;
}

interface SubmissionRow {
  id: string;
  student_id: string;
  student_name: string;
  student_email: string;
  avatar_tone: AvatarTone;
  answer_text: string;
  attachment_url: string;
  status: string;
  score: number | null;
  teacher_feedback: string;
  submitted_at: string;
}

export function AssignmentsTab({ classId, role }: { classId: string; role: UserRole }) {
  const isManager = role === 'teacher' || role === 'admin';
  const [items, setItems] = useState<AssignmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');

  // Teacher create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [url, setUrl] = useState('');
  const [maxScore, setMaxScore] = useState(100);
  const [dueAt, setDueAt] = useState('');

  // Teacher grade modal
  const [gradeTarget, setGradeTarget] = useState<AssignmentRow | null>(null);
  const [subs, setSubs] = useState<SubmissionRow[]>([]);
  const [draftScores, setDraftScores] = useState<Record<string, { score: number; feedback: string }>>({});

  // Student submit modal
  const [submitTarget, setSubmitTarget] = useState<AssignmentRow | null>(null);
  const [answerText, setAnswerText] = useState('');
  const [answerUrl, setAnswerUrl] = useState('');

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? '' : c)), 2400);
  };

  const load = async () => {
    const res = await fetch(`/api/classes/${classId}/assignments`, { cache: 'no-store' });
    if (res.ok) setItems((await res.json()).assignments || []);
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`/api/classes/${classId}/assignments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        instructions,
        attachment_url: url,
        max_score: maxScore,
        due_at: dueAt ? `${dueAt} 23:59:59` : null,
        allow_late: true,
        status: 'published',
      }),
    });
    if (res.ok) {
      setCreateOpen(false);
      setTitle('');
      setInstructions('');
      setUrl('');
      flash('Tugas baru diterbitkan.');
      await load();
    }
  };

  const openGrading = async (asg: AssignmentRow) => {
    setGradeTarget(asg);
    const res = await fetch(`/api/assignments/${asg.id}/submissions`, { cache: 'no-store' });
    if (res.ok) {
      const list = ((await res.json()).submissions || []) as SubmissionRow[];
      setSubs(list);
      const d: Record<string, { score: number; feedback: string }> = {};
      list.forEach((s) => {
        d[s.student_id] = { score: s.score ?? 85, feedback: s.teacher_feedback || '' };
      });
      setDraftScores(d);
    }
  };

  const saveGrade = async (asgId: string, studentId: string) => {
    const d = draftScores[studentId];
    if (!d) return;
    const res = await fetch(`/api/assignments/${asgId}/grade`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ student_id: studentId, score: d.score, teacher_feedback: d.feedback, status: 'graded' }),
    });
    if (res.ok) {
      flash('Nilai tugas disimpan.');
      if (gradeTarget) await openGrading(gradeTarget);
      await load();
    }
  };

  const openSubmit = (asg: AssignmentRow) => {
    setSubmitTarget(asg);
    setAnswerText(asg.answer_text || '');
    setAnswerUrl(asg.sub_attachment_url || '');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submitTarget) return;
    const res = await fetch(`/api/assignments/${submitTarget.id}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answer_text: answerText, attachment_url: answerUrl }),
    });
    if (res.ok) {
      setSubmitTarget(null);
      flash('Tugas berhasil dikumpulkan!');
      await load();
    }
  };

  if (loading) return <div className="card muted text-sm">Memuat daftar tugas...</div>;

  return (
    <div className="stack">
      <div className="between" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
        <h2 className="row" style={{ fontSize: '1.2rem', gap: '0.5rem' }}>
          <ClipboardList size={18} color="var(--accent-teal)" aria-hidden="true" />
          <span>Tugas &amp; PR ({items.length})</span>
        </h2>
        {isManager ? (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setCreateOpen(true)}>
            <Plus size={14} aria-hidden="true" />
            <span>Buat Tugas Baru</span>
          </button>
        ) : null}
      </div>

      {items.length === 0 ? (
        <div className="card muted text-sm">Belum ada tugas di kelas ini.</div>
      ) : (
        <div className="stack-sm">
          {items.map((asg) => (
            <article key={asg.id} className="card stack-sm">
              <div className="between" style={{ flexWrap: 'wrap', gap: '0.6rem', alignItems: 'flex-start' }}>
                <div className="stack-xs" style={{ maxInlineSize: '65ch' }}>
                  <div className="row-wrap" style={{ gap: '0.45rem' }}>
                    {isManager ? (
                      <StatusPill
                        label={`${asg.submission_count || 0}/${asg.enrolled_count || 0} terkumpul`}
                        tone={asg.pending_grade_count ? 'amber' : 'teal'}
                      />
                    ) : asg.sub_status === 'graded' ? (
                      <StatusPill label={`Dinilai: ${asg.score}/${asg.max_score}`} tone="teal" />
                    ) : asg.sub_status ? (
                      <StatusPill label={asg.sub_status === 'late' ? 'Terkumpul (Terlambat)' : 'Menunggu Nilai'} tone="amber" />
                    ) : (
                      <StatusPill label="Belum Dikumpulkan" tone="rust" />
                    )}
                    {asg.due_at ? (
                      <span className="mono text-xs muted">Tenggat: {formatDateTime(asg.due_at)}</span>
                    ) : null}
                  </div>
                  <h3 className="font-sans-heading" style={{ fontSize: '1.08rem', fontWeight: 700 }}>{asg.title}</h3>
                  <p className="text-sm secondary">{asg.instructions}</p>
                </div>

                <div className="row-wrap" style={{ gap: '0.45rem' }}>
                  {asg.attachment_url ? (
                    <a href={asg.attachment_url} target="_blank" rel="noopener noreferrer" className="btn btn-soft btn-sm">
                      <ExternalLink size={14} aria-hidden="true" />
                      <span>Lampiran</span>
                    </a>
                  ) : null}
                  {isManager ? (
                    <button type="button" className="btn btn-dark btn-sm" onClick={() => openGrading(asg)}>
                      Periksa &amp; Nilai {asg.pending_grade_count ? `(${asg.pending_grade_count})` : ''}
                    </button>
                  ) : asg.sub_status === 'graded' ? null : (
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => openSubmit(asg)}>
                      {asg.sub_id ? 'Perbarui Jawaban' : 'Kumpulkan Tugas'}
                    </button>
                  )}
                </div>
              </div>

              {!isManager && asg.teacher_feedback ? (
                <div className="alert alert-blue text-sm">
                  <span><strong>Umpan Balik Guru:</strong> {asg.teacher_feedback}</span>
                </div>
              ) : null}
            </article>
          ))}
        </div>
      )}

      {/* Teacher Create Assignment Modal */}
      <ModalDialog open={createOpen} title="Buat Tugas Baru" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreate} className="dialog-body">
          <FormField label="Judul Tugas" errorText="Minimal 3 karakter.">
            {(props) => <input {...props} className="input" required autoFocus value={title} onChange={(e) => setTitle(e.target.value)} />}
          </FormField>
          <div className="field">
            <label htmlFor="asg-inst">Instruksi Tugas</label>
            <textarea id="asg-inst" className="textarea" required minLength={5} value={instructions} onChange={(e) => setInstructions(e.target.value)} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: '0.6rem' }}>
            <div className="field">
              <label htmlFor="asg-due">Batas Waktu</label>
              <input id="asg-due" type="date" className="input" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="asg-max">Skor Maks</label>
              <input id="asg-max" type="number" min={10} max={100} className="input mono" value={maxScore} onChange={(e) => setMaxScore(Number(e.target.value))} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="asg-url">Tautan Referensi (Opsional)</label>
            <input id="asg-url" type="url" className="input" placeholder="https://..." value={url} onChange={(e) => setUrl(e.target.value)} />
          </div>
          <div className="dialog-foot" style={{ margin: '0 -1.4rem -1.35rem' }}>
            <button type="button" className="btn btn-soft" onClick={() => setCreateOpen(false)}>Batal</button>
            <button type="submit" className="btn btn-primary">Terbitkan Tugas</button>
          </div>
        </form>
      </ModalDialog>

      {/* Teacher Grading Modal */}
      <ModalDialog open={Boolean(gradeTarget)} title={`Penilaian: ${gradeTarget?.title || ''}`} onClose={() => setGradeTarget(null)} wide>
        <div className="dialog-body">
          {subs.length === 0 ? (
            <p className="muted text-sm">Belum ada siswa yang mengumpulkan tugas ini.</p>
          ) : (
            subs.map((s) => {
              const d = draftScores[s.student_id] || { score: 0, feedback: '' };
              return (
                <div key={s.id} className="card-subtle stack-sm">
                  <div className="between">
                    <span className="row" style={{ gap: '0.5rem' }}>
                      <AvatarBadge name={s.student_name} tone={s.avatar_tone} size="sm" />
                      <strong>{s.student_name}</strong>
                    </span>
                    <StatusPill label={s.status === 'graded' ? `Nilai ${s.score}` : s.status === 'late' ? 'Terlambat' : 'Menunggu'} tone={s.status === 'graded' ? 'teal' : 'amber'} />
                  </div>
                  <p className="text-sm" style={{ whiteSpace: 'pre-wrap' }}>{s.answer_text}</p>
                  <div style={{ display: 'grid', gridTemplateColumns: '110px 1fr auto', gap: '0.5rem', alignItems: 'end' }}>
                    <div className="field">
                      <label className="text-xs">Skor</label>
                      <input type="number" min={0} max={gradeTarget?.max_score || 100} className="input mono" value={d.score} onChange={(e) => setDraftScores((p) => ({ ...p, [s.student_id]: { ...d, score: Number(e.target.value) } }))} />
                    </div>
                    <div className="field">
                      <label className="text-xs">Catatan Guru</label>
                      <input className="input" placeholder="Umpan balik..." value={d.feedback} onChange={(e) => setDraftScores((p) => ({ ...p, [s.student_id]: { ...d, feedback: e.target.value } }))} />
                    </div>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => gradeTarget && saveGrade(gradeTarget.id, s.student_id)}>
                      Simpan
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </ModalDialog>

      {/* Student Submit Modal */}
      <ModalDialog open={Boolean(submitTarget)} title={`Kumpulkan: ${submitTarget?.title || ''}`} onClose={() => setSubmitTarget(null)}>
        <form onSubmit={handleSubmit} className="dialog-body">
          <div className="field">
            <label htmlFor="sub-ans">Jawaban / Laporan Anda</label>
            <textarea id="sub-ans" className="textarea" required minLength={3} style={{ minBlockSize: '150px' }} value={answerText} onChange={(e) => setAnswerText(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="sub-url">Tautan Google Drive / Dokumen (Opsional)</label>
            <input id="sub-url" type="url" className="input" placeholder="https://..." value={answerUrl} onChange={(e) => setAnswerUrl(e.target.value)} />
          </div>
          <div className="dialog-foot" style={{ margin: '0 -1.4rem -1.35rem' }}>
            <button type="button" className="btn btn-soft" onClick={() => setSubmitTarget(null)}>Batal</button>
            <button type="submit" className="btn btn-primary">Kirim Jawaban</button>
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

/* ---------- 2. ATTENDANCE / PRESENSI TAB ---------- */
interface AttendanceSessionRow {
  id: string;
  title: string;
  session_date: string;
  status: 'open' | 'closed';
  hadir_count: number;
  total_recorded: number;
  enrolled_count: number;
  my_record?: { status: string; checked_in_at: string } | null;
  records?: Array<{ student_id: string; student_name: string; avatar_tone: AvatarTone; status: string }>;
}

export function AttendanceTab({
  classId,
  role,
  students,
}: {
  classId: string;
  role: UserRole;
  students: Array<{ id: string; name: string; avatar_tone: AvatarTone }>;
}) {
  const isManager = role === 'teacher' || role === 'admin';
  const [sessions, setSessions] = useState<AttendanceSessionRow[]>([]);
  const [openModal, setOpenModal] = useState(false);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [toast, setToast] = useState('');

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? '' : c)), 2200);
  };

  const load = async () => {
    const res = await fetch(`/api/classes/${classId}/attendance`, { cache: 'no-store' });
    if (res.ok) setSessions((await res.json()).sessions || []);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId]);

  const createSession = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`/api/classes/${classId}/attendance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, session_date: date }),
    });
    if (res.ok) {
      setOpenModal(false);
      setTitle('');
      flash('Sesi presensi dibuka.');
      await load();
    }
  };

  const checkIn = async (sessionId: string) => {
    const res = await fetch(`/api/attendance/${sessionId}/checkin`, { method: 'POST' });
    if (res.ok) {
      flash('Presensi kehadiran berhasil dicatat!');
      await load();
    }
  };

  const toggleSession = async (ses: AttendanceSessionRow) => {
    const action = ses.status === 'open' ? 'close' : 'reopen';
    const res = await fetch(`/api/attendance/${ses.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    if (res.ok) await load();
  };

  const markStudent = async (sessionId: string, studentId: string, status: string) => {
    const res = await fetch(`/api/attendance/${sessionId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'mark', student_id: studentId, status }),
    });
    if (res.ok) await load();
  };

  return (
    <div className="stack">
      <div className="between" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
        <h2 className="row" style={{ fontSize: '1.2rem', gap: '0.5rem' }}>
          <CalendarCheck size={18} color="var(--accent-teal)" aria-hidden="true" />
          <span>Presensi Online ({sessions.length} sesi)</span>
        </h2>
        {isManager ? (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setOpenModal(true)}>
            <Plus size={14} aria-hidden="true" />
            <span>Buka Sesi Presensi</span>
          </button>
        ) : null}
      </div>

      {sessions.map((ses) => (
        <article key={ses.id} className="card stack-sm">
          <div className="between" style={{ flexWrap: 'wrap', gap: '0.6rem' }}>
            <div className="stack-xs">
              <div className="row" style={{ gap: '0.45rem' }}>
                <StatusPill label={ses.status === 'open' ? 'Dibuka' : 'Ditutup'} tone={ses.status === 'open' ? 'blue' : 'muted'} />
                <span className="mono text-xs muted">{formatShortDate(ses.session_date)}</span>
              </div>
              <h3 className="font-sans-heading" style={{ fontSize: '1.05rem', fontWeight: 700 }}>{ses.title}</h3>
            </div>

            {isManager ? (
              <div className="row" style={{ gap: '0.5rem' }}>
                <span className="mono text-xs secondary">{ses.hadir_count}/{ses.enrolled_count} hadir</span>
                <button type="button" className="btn btn-soft btn-sm" onClick={() => toggleSession(ses)}>
                  {ses.status === 'open' ? 'Tutup Sesi' : 'Buka Lagi'}
                </button>
              </div>
            ) : ses.my_record ? (
              <StatusPill label={`Tercatat: ${ses.my_record.status.toUpperCase()}`} tone="teal" />
            ) : ses.status === 'open' ? (
              <button type="button" className="btn btn-primary btn-sm" onClick={() => checkIn(ses.id)}>
                <Check size={14} aria-hidden="true" />
                <span>Isi Hadir Sekarang</span>
              </button>
            ) : (
              <StatusPill label="Sesi Ditutup" tone="muted" />
            )}
          </div>

          {isManager && students.length > 0 ? (
            <div className="row-wrap" style={{ gap: '0.5rem', paddingBlockStart: '0.4rem' }}>
              {students.map((stu) => {
                const rec = ses.records?.find((r) => r.student_id === stu.id);
                return (
                  <div key={stu.id} className="card-subtle row" style={{ gap: '0.5rem', padding: '0.45rem 0.65rem' }}>
                    <AvatarBadge name={stu.name} tone={stu.avatar_tone} size="sm" />
                    <span className="text-xs" style={{ fontWeight: 600 }}>{stu.name.split(' ')[0]}</span>
                    <select
                      className="select"
                      style={{ minBlockSize: 28, paddingBlock: 2, paddingInline: 6, fontSize: '0.75rem', inlineSize: 'auto' }}
                      value={rec?.status || 'alpa'}
                      onChange={(e) => markStudent(ses.id, stu.id, e.target.value)}
                    >
                      <option value="hadir">Hadir</option>
                      <option value="izin">Izin</option>
                      <option value="sakit">Sakit</option>
                      <option value="alpa">Alpa</option>
                    </select>
                  </div>
                );
              })}
            </div>
          ) : null}
        </article>
      ))}

      <ModalDialog open={openModal} title="Buka Sesi Presensi Baru" onClose={() => setOpenModal(false)}>
        <form onSubmit={createSession} className="dialog-body">
          <FormField label="Judul Pertemuan" errorText="Minimal 3 karakter.">
            {(props) => <input {...props} className="input" required autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Pertemuan 4: Usaha & Energi" />}
          </FormField>
          <div className="field">
            <label htmlFor="att-d">Tanggal Pertemuan</label>
            <input id="att-d" type="date" className="input" required value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="dialog-foot" style={{ margin: '0 -1.4rem -1.35rem' }}>
            <button type="button" className="btn btn-soft" onClick={() => setOpenModal(false)}>Batal</button>
            <button type="submit" className="btn btn-primary">Buka Presensi</button>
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

/* ---------- 3. DISCUSSION & ANNOUNCEMENTS TAB ---------- */
interface TopicRow {
  id: string;
  title: string;
  body: string;
  author_name: string;
  author_role: UserRole;
  avatar_tone: AvatarTone;
  is_pinned: number;
  reply_count: number;
  created_at: string;
}

interface ReplyRow {
  id: string;
  body: string;
  author_name: string;
  author_role: UserRole;
  avatar_tone: AvatarTone;
  is_teacher_answer: number;
  created_at: string;
}

export function ForumTab({ classId, role }: { classId: string; role: UserRole }) {
  const isManager = role === 'teacher' || role === 'admin';
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [topics, setTopics] = useState<TopicRow[]>([]);
  const [activeTopic, setActiveTopic] = useState<TopicRow | null>(null);
  const [replies, setReplies] = useState<ReplyRow[]>([]);
  const [replyText, setReplyText] = useState('');

  const [annOpen, setAnnOpen] = useState(false);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');

  const [topicOpen, setTopicOpen] = useState(false);
  const [tTitle, setTTitle] = useState('');
  const [tBody, setTBody] = useState('');

  const load = async () => {
    const [aRes, tRes] = await Promise.all([
      fetch(`/api/classes/${classId}/announcements`, { cache: 'no-store' }),
      fetch(`/api/classes/${classId}/discussions`, { cache: 'no-store' }),
    ]);
    if (aRes.ok) setAnnouncements((await aRes.json()).announcements || []);
    if (tRes.ok) setTopics((await tRes.json()).topics || []);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId]);

  const openTopic = async (t: TopicRow) => {
    setActiveTopic(t);
    const res = await fetch(`/api/discussions/${t.id}/replies`, { cache: 'no-store' });
    if (res.ok) setReplies((await res.json()).replies || []);
  };

  const sendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTopic || !replyText.trim()) return;
    const res = await fetch(`/api/discussions/${activeTopic.id}/replies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body: replyText }),
    });
    if (res.ok) {
      setReplyText('');
      await openTopic(activeTopic);
      await load();
    }
  };

  const createAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`/api/classes/${classId}/announcements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: annTitle, body: annBody, is_pinned: true }),
    });
    if (res.ok) {
      setAnnOpen(false);
      setAnnTitle('');
      setAnnBody('');
      await load();
    }
  };

  const createTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`/api/classes/${classId}/discussions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: tTitle, body: tBody }),
    });
    if (res.ok) {
      setTopicOpen(false);
      setTTitle('');
      setTBody('');
      await load();
    }
  };

  return (
    <div className="grid-two-aside">
      <section className="stack">
        <div className="between" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
          <h2 className="row" style={{ fontSize: '1.15rem', gap: '0.5rem' }}>
            <MessageSquare size={18} color="var(--accent-teal)" aria-hidden="true" />
            <span>Forum Diskusi ({topics.length})</span>
          </h2>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setTopicOpen(true)}>
            <Plus size={14} aria-hidden="true" />
            <span>Topik Baru</span>
          </button>
        </div>

        {topics.map((t) => (
          <article key={t.id} className="card stack-sm">
            <div className="between">
              <span className="row" style={{ gap: '0.5rem' }}>
                <AvatarBadge name={t.author_name} tone={t.avatar_tone} size="sm" />
                <div>
                  <strong className="text-sm">{t.author_name}</strong>
                  <div className="text-xs muted">{formatDateTime(t.created_at)}</div>
                </div>
              </span>
              {t.is_pinned ? <StatusPill label="Disematkan" tone="amber" /> : null}
            </div>
            <h3 className="font-sans-heading" style={{ fontSize: '1.03rem', fontWeight: 700 }}>{t.title}</h3>
            <p className="text-sm secondary">{t.body}</p>
            <div>
              <button type="button" className="btn btn-soft btn-sm" onClick={() => openTopic(t)}>
                <MessageSquare size={14} aria-hidden="true" />
                <span>{t.reply_count} Balasan — Buka Diskusi</span>
              </button>
            </div>
          </article>
        ))}
      </section>

      <aside className="card stack">
        <div className="between">
          <h2 className="row" style={{ fontSize: '1.05rem', gap: '0.45rem' }}>
            <Megaphone size={16} color="var(--accent-amber)" aria-hidden="true" />
            <span>Pengumuman Kelas</span>
          </h2>
          {isManager ? (
            <button type="button" className="btn btn-sm btn-soft" onClick={() => setAnnOpen(true)}>
              + Buat
            </button>
          ) : null}
        </div>
        {announcements.length === 0 ? (
          <p className="text-xs muted">Belum ada pengumuman di kelas ini.</p>
        ) : (
          announcements.map((a) => (
            <div key={a.id} className="card-subtle stack-xs">
              <strong className="text-sm">{a.title}</strong>
              <p className="text-xs secondary">{a.body}</p>
              <span className="text-xs muted">{formatDateTime(a.created_at)}</span>
            </div>
          ))
        )}
      </aside>

      <ModalDialog open={Boolean(activeTopic)} title={activeTopic?.title || 'Diskusi'} onClose={() => setActiveTopic(null)} wide>
        <div className="dialog-body">
          <p className="text-sm secondary">{activeTopic?.body}</p>
          <div className="stack-xs" style={{ paddingBlockStart: '0.5rem', borderBlockStart: '1px solid var(--border-subtle)' }}>
            {replies.length === 0 ? (
              <p className="text-xs muted">Belum ada balasan. Jadilah yang pertama menjawab!</p>
            ) : (
              replies.map((r) => (
                <div key={r.id} className="card-subtle stack-xs">
                  <div className="between">
                    <span className="row" style={{ gap: '0.45rem' }}>
                      <AvatarBadge name={r.author_name} tone={r.avatar_tone} size="sm" />
                      <strong className="text-xs">{r.author_name}</strong>
                    </span>
                    {r.is_teacher_answer ? <StatusPill label="Jawaban Guru" tone="teal" /> : null}
                  </div>
                  <p className="text-sm">{r.body}</p>
                </div>
              ))
            )}
          </div>
          <form onSubmit={sendReply} className="row" style={{ gap: '0.5rem' }}>
            <input className="input" required placeholder="Tulis balasan diskusi..." value={replyText} onChange={(e) => setReplyText(e.target.value)} />
            <button type="submit" className="btn btn-primary">
              <Send size={15} aria-hidden="true" />
              <span>Kirim</span>
            </button>
          </form>
        </div>
      </ModalDialog>

      <ModalDialog open={topicOpen} title="Buat Topik Diskusi Baru" onClose={() => setTopicOpen(false)}>
        <form onSubmit={createTopic} className="dialog-body">
          <FormField label="Judul Pertanyaan / Topik" errorText="Minimal 3 karakter.">
            {(props) => <input {...props} className="input" required autoFocus value={tTitle} onChange={(e) => setTTitle(e.target.value)} />}
          </FormField>
          <div className="field">
            <label htmlFor="top-b">Detail Diskusi</label>
            <textarea id="top-b" className="textarea" required minLength={5} value={tBody} onChange={(e) => setTBody(e.target.value)} />
          </div>
          <div className="dialog-foot" style={{ margin: '0 -1.4rem -1.35rem' }}>
            <button type="button" className="btn btn-soft" onClick={() => setTopicOpen(false)}>Batal</button>
            <button type="submit" className="btn btn-primary">Kirim Topik</button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog open={annOpen} title="Pengumuman Kelas Baru" onClose={() => setAnnOpen(false)}>
        <form onSubmit={createAnnouncement} className="dialog-body">
          <FormField label="Judul Pengumuman" errorText="Minimal 3 karakter.">
            {(props) => <input {...props} className="input" required autoFocus value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} />}
          </FormField>
          <div className="field">
            <label htmlFor="cann-b">Isi Pengumuman</label>
            <textarea id="cann-b" className="textarea" required minLength={5} value={annBody} onChange={(e) => setAnnBody(e.target.value)} />
          </div>
          <div className="dialog-foot" style={{ margin: '0 -1.4rem -1.35rem' }}>
            <button type="button" className="btn btn-soft" onClick={() => setAnnOpen(false)}>Batal</button>
            <button type="submit" className="btn btn-primary">Terbitkan</button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}

/* ---------- 4. TEACHER CLASS REPORT CARD TAB ---------- */
interface ClassReportRow {
  studentId: string;
  name: string;
  nisn: string;
  avatar_tone: AvatarTone;
  attendancePct: number;
  modulePct: number;
  assignmentAvg: number | null;
  examAvg: number | null;
  finalScore: number;
  predicate: string;
}

export function ClassReportTab({ classId }: { classId: string }) {
  const [rows, setRows] = useState<ClassReportRow[]>([]);
  useEffect(() => {
    fetch(`/api/report-card?classId=${encodeURIComponent(classId)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => setRows(j.rows || []));
  }, [classId]);

  return (
    <div className="card stack">
      <div className="between" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
        <div>
          <h2 style={{ fontSize: '1.15rem' }}>Rekap Rapor Kelas (20% Presensi · 30% Tugas · 50% Ujian)</h2>
          <p className="text-xs muted">Diekspor aman dengan perlindungan formula-injection CSV.</p>
        </div>
        <a href={`/api/report-card?classId=${encodeURIComponent(classId)}&format=csv`} className="btn btn-dark btn-sm" download>
          <Download size={14} aria-hidden="true" />
          <span>Unduh Rapor CSV</span>
        </a>
      </div>
      <div className="table-wrapper" tabIndex={0} role="region" aria-label="Rekap rapor kelas">
        <table className="data-table">
          <thead>
            <tr>
              <th>Siswa</th>
              <th>NISN</th>
              <th>Presensi</th>
              <th>Materi</th>
              <th>Tugas</th>
              <th>Ujian</th>
              <th>Nilai Akhir</th>
              <th>Predikat</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.studentId}>
                <th>
                  <span className="row" style={{ gap: '0.5rem' }}>
                    <AvatarBadge name={r.name} tone={r.avatar_tone} size="sm" />
                    <span>{r.name}</span>
                  </span>
                </th>
                <td data-label="NISN" className="mono text-xs">{r.nisn}</td>
                <td data-label="Presensi" className="mono">{r.attendancePct}%</td>
                <td data-label="Materi" className="mono">{r.modulePct}%</td>
                <td data-label="Tugas" className="mono">{r.assignmentAvg ?? '-'}</td>
                <td data-label="Ujian" className="mono">{r.examAvg ?? '-'}</td>
                <td data-label="Akhir" className="mono" style={{ fontWeight: 700 }}>{r.finalScore}</td>
                <td data-label="Predikat">
                  <StatusPill label={r.predicate} tone={r.finalScore >= 80 ? 'teal' : r.finalScore >= 70 ? 'amber' : 'rust'} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
