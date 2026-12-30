'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  Check,
  ClipboardCheck,
  Clock,
  Eye,
  FileText,
  GripHorizontal,
  Plus,
  Radio,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { AvatarBadge } from './AvatarBadge';
import { StatusPill } from './StatusPill';
import { examStatusLabel } from '@/lib/format';
import type { BentoLayoutItem, TeacherDashboardData } from '@/lib/types';

interface WidgetMeta {
  title: string;
  desc: string;
  defaultSize: [number, number];
  min: [number, number];
  dark?: boolean;
}

const COLS = 12;
const GAP = 16;
const ROW = 122;
const STEP = ROW + GAP;

const WIDGET_META: Record<string, WidgetMeta> = {
  kpi_students: {
    title: 'Total Siswa',
    desc: 'Ringkasan siswa terdaftar di semua kelas',
    defaultSize: [3, 1],
    min: [2, 1],
  },
  kpi_average: {
    title: 'Rata-rata Nilai',
    desc: 'Skor rata-rata seluruh ujian terkoreksi',
    defaultSize: [3, 1],
    min: [2, 1],
  },
  kpi_pending: {
    title: 'Esai Perlu Koreksi',
    desc: 'Antrean jawaban esai menunggu nilai guru',
    defaultSize: [3, 1],
    min: [2, 1],
  },
  kpi_classes: {
    title: 'Kelas & Materi',
    desc: 'Jumlah kelas aktif dan modul terbit',
    defaultSize: [3, 1],
    min: [2, 1],
    dark: true,
  },
  live: {
    title: 'Ujian Live',
    desc: 'Pantau timer dan jumlah peserta aktif',
    defaultSize: [7, 2],
    min: [5, 2],
  },
  insights: {
    title: 'Sorotan & Rekomendasi',
    desc: 'Tindakan prioritas dari data kelas nyata',
    defaultSize: [5, 3],
    min: [4, 2],
    dark: true,
  },
  recent: {
    title: 'Daftar Ujian Terbaru',
    desc: 'Tabel filter status ujian kelas',
    defaultSize: [7, 3],
    min: [5, 2],
  },
  scores: {
    title: 'Distribusi Nilai',
    desc: 'Grafik batang rentang nilai kelas',
    defaultSize: [5, 2],
    min: [4, 2],
  },
  top_students: {
    title: 'Peringkat Siswa',
    desc: 'Siswa dengan rata-rata nilai tertinggi',
    defaultSize: [4, 2],
    min: [3, 2],
  },
  module_progress: {
    title: 'Progres Materi Kelas',
    desc: 'Persentase penyelesaian modul per kelas',
    defaultSize: [4, 2],
    min: [3, 2],
  },
  proctor_watch: {
    title: 'Monitor Pengawasan',
    desc: 'Pantau siswa dengan catatan aktivitas',
    defaultSize: [4, 2],
    min: [3, 2],
  },
};

const DEFAULT_LAYOUT: BentoLayoutItem[] = [
  { id: 'kpi_students', x: 0, y: 0, w: 3, h: 1 },
  { id: 'kpi_average', x: 3, y: 0, w: 3, h: 1 },
  { id: 'kpi_pending', x: 6, y: 0, w: 3, h: 1 },
  { id: 'kpi_classes', x: 9, y: 0, w: 3, h: 1 },
  { id: 'live', x: 0, y: 1, w: 7, h: 2 },
  { id: 'insights', x: 7, y: 1, w: 5, h: 3 },
  { id: 'recent', x: 0, y: 3, w: 7, h: 3 },
  { id: 'scores', x: 7, y: 4, w: 5, h: 2 },
];

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const hits = (a: BentoLayoutItem, b: BentoLayoutItem) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

function compactLayout(items: BentoLayoutItem[], heldId?: string): BentoLayoutItem[] {
  const held = heldId ? items.find((i) => i.id === heldId) : undefined;
  const done: BentoLayoutItem[] = held ? [{ ...held }] : [];
  const rest = items
    .filter((i) => i.id !== heldId)
    .sort((a, b) => a.y - b.y || a.x - b.x);

  for (const item of rest) {
    const n = { ...item };
    const free = (x: number, y: number) => !done.some((d) => hits({ ...n, x, y }, d));
    if (!free(n.x, n.y)) {
      const side = Array.from({ length: COLS + 1 - n.w }, (_, i) => i)
        .sort((a, b) => Math.abs(a - n.x) - Math.abs(b - n.x))
        .find((x) => free(x, n.y));
      if (side !== undefined) n.x = side;
    }
    while (!free(n.x, n.y)) n.y += 1;
    while (n.y > 0 && free(n.x, n.y - 1)) n.y -= 1;
    done.push(n);
  }
  return done;
}

export function BentoBoard() {
  const [data, setData] = useState<TeacherDashboardData | null>(null);
  const [layout, setLayout] = useState<BentoLayoutItem[]>(DEFAULT_LAYOUT);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | 'live' | 'scheduled' | 'closed' | 'draft'>('all');
  const [toast, setToast] = useState('');
  const [saving, setSaving] = useState(false);
  const [extending, setExtending] = useState(false);

  const boardRef = useRef<HTMLDivElement>(null);
  const [boardWidth, setBoardWidth] = useState(1120);
  const [editing, setEditing] = useState(false);
  const [activeDrag, setActiveDrag] = useState<{
    id: string;
    mode: 'move' | 'size';
    px?: number;
    py?: number;
    pw?: number;
    ph?: number;
    slot: BentoLayoutItem;
  } | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 2400);
  };

  const fetchDashboard = async () => {
    try {
      const res = await fetch('/api/dashboard', { cache: 'no-store' });
      const json = (await res.json()) as TeacherDashboardData;
      if (!res.ok) throw new Error('Gagal memuat ringkasan.');
      setData(json);
      if (Array.isArray(json.layout) && json.layout.length > 0) {
        const valid = json.layout.filter((item) => Boolean(WIDGET_META[item.id]));
        if (valid.length > 0) setLayout(compactLayout(valid));
      }
    } catch {
      setError('Gagal memuat data dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  useEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    const update = () => setBoardWidth(el.clientWidth || 1120);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [loading]);

  const colWidth = (boardWidth + GAP) / COLS;
  const totalRows = useMemo(() => Math.max(6, ...layout.map((i) => i.y + i.h)), [layout]);

  const saveLayout = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/layout', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ layout }),
      });
      if (!res.ok) throw new Error();
      showToast('Tata letak berhasil disimpan.');
    } catch {
      showToast('Gagal menyimpan tata letak.');
    } finally {
      setSaving(false);
    }
  };

  const resetLayout = async () => {
    await fetch('/api/layout', { method: 'DELETE' });
    setLayout(DEFAULT_LAYOUT);
    showToast('Tata letak dikembalikan ke standar.');
  };

  const addWidget = (id: string) => {
    if (layout.some((i) => i.id === id)) return;
    const [w, h] = WIDGET_META[id].defaultSize;
    let x = 0;
    let y = 0;
    while (layout.some((i) => hits({ id, x, y, w, h }, i))) {
      x += 1;
      if (x > COLS - w) {
        x = 0;
        y += 1;
      }
    }
    setLayout((prev) => compactLayout([...prev, { id, x, y, w, h }]));
    showToast(`Widget "${WIDGET_META[id].title}" ditambahkan.`);
  };

  const removeWidget = (id: string) => {
    if (layout.length <= 1) return;
    setLayout((prev) => compactLayout(prev.filter((i) => i.id !== id)));
  };

  const extendLiveExam = async () => {
    if (!data?.liveExam) return;
    setExtending(true);
    try {
      const res = await fetch(`/api/exams/${data.liveExam.id}/extend`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ minutes: 10 }),
      });
      if (!res.ok) throw new Error();
      showToast('Waktu ujian ditambah +10 menit.');
      await fetchDashboard();
    } catch {
      showToast('Gagal menambah waktu.');
    } finally {
      setExtending(false);
    }
  };

  const startHold = (e: React.PointerEvent, item: BentoLayoutItem, mode: 'move' | 'size') => {
    if (e.button !== 0 || window.innerWidth < 1100) return;
    e.preventDefault();
    const startX = e.pageX;
    const startY = e.pageY;
    const origPx = item.x * colWidth;
    const origPy = item.y * STEP;
    const origW = item.w * colWidth;
    const origH = item.h * STEP;
    const baseLayout = layout;
    const [minW, minH] = WIDGET_META[item.id].min;

    setEditing(true);
    setActiveDrag({ id: item.id, mode, slot: item });

    const onMove = (ev: PointerEvent) => {
      const dx = ev.pageX - startX;
      const dy = ev.pageY - startY;
      let nextItem: BentoLayoutItem;

      if (mode === 'size') {
        nextItem = {
          ...item,
          w: clamp(item.w + Math.round(dx / colWidth), minW, COLS - item.x),
          h: Math.max(minH, item.h + Math.round(dy / STEP)),
        };
        setActiveDrag({
          id: item.id,
          mode,
          pw: Math.max(minW * colWidth, origW + dx) - GAP,
          ph: Math.max(minH * STEP, origH + dy) - GAP,
          slot: nextItem,
        });
      } else {
        const px = Math.max(0, origPx + dx);
        const py = Math.max(0, origPy + dy);
        nextItem = {
          ...item,
          x: clamp(Math.round(px / colWidth), 0, COLS - item.w),
          y: Math.max(0, Math.round(py / STEP)),
        };
        setActiveDrag({ id: item.id, mode, px, py, slot: nextItem });
      }
      setLayout(compactLayout([...baseLayout.filter((i) => i.id !== item.id), nextItem], item.id));
    };

    const onUp = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      setEditing(false);
      setActiveDrag(null);
      if (ev.type === 'pointercancel') {
        setLayout(baseLayout);
      } else {
        setLayout((prev) => compactLayout(prev));
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleGripKeyDown = (e: React.KeyboardEvent, item: BentoLayoutItem) => {
    if (window.innerWidth < 1100) return;
    const dirs: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const dir = dirs[e.key];
    if (!dir) return;
    e.preventDefault();
    const [minW, minH] = WIDGET_META[item.id].min;
    const next = { ...item };
    if (e.shiftKey) {
      next.w = clamp(next.w + dir[0], minW, COLS - next.x);
      next.h = Math.max(minH, next.h + dir[1]);
    } else {
      next.x = clamp(next.x + dir[0], 0, COLS - next.w);
      next.y = Math.max(0, next.y + dir[1]);
    }
    setLayout((prev) => compactLayout([...prev.filter((i) => i.id !== item.id), next], item.id));
  };

  if (loading) {
    return (
      <div className="stack-lg">
        <div className="card" style={{ padding: '2rem', textAlign: 'center' }}>
          <p className="muted">Memuat ringkasan dashboard guru...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="alert alert-rust" role="alert">
        <span>{error || 'Gagal memuat dashboard.'}</span>
      </div>
    );
  }

  const filteredExams = data.recentExams.filter((ex) => filter === 'all' || ex.status === filter);
  const maxBucket = Math.max(1, ...data.scoreDistribution.map((b) => b.count));

  const renderWidgetHeader = (item: BentoLayoutItem, label: string, iconEl: React.ReactNode, compact = false) => (
    <div className="between" style={{ gap: '0.5rem' }}>
      <div
        className="row bento-grip"
        tabIndex={0}
        role="group"
        aria-label={`Geser widget ${label} (gunakan tombol panah, Shift+panah untuk ubah ukuran)`}
        onPointerDown={(e) => startHold(e, item, 'move')}
        onKeyDown={(e) => handleGripKeyDown(e, item)}
        style={{ gap: '0.45rem', minInlineSize: 0 }}
      >
        <GripHorizontal size={14} opacity={0.5} aria-hidden="true" />
        <h2
          className="font-sans-heading truncate"
          style={{ fontSize: compact ? '0.84rem' : '1rem', fontWeight: compact ? 600 : 700 }}
        >
          {label}
        </h2>
      </div>
      <div className="row" style={{ gap: '0.3rem', flexShrink: 0 }}>
        {iconEl}
        <button
          type="button"
          className="bento-remove-btn"
          title="Sembunyikan widget"
          aria-label={`Sembunyikan widget ${label}`}
          onClick={() => removeWidget(item.id)}
        >
          <X size={14} aria-hidden="true" />
        </button>
      </div>
    </div>
  );

  const renderWidgetBody = (item: BentoLayoutItem) => {
    switch (item.id) {
      case 'kpi_students':
        return (
          <>
            {renderWidgetHeader(item, 'Total Siswa', <Users size={16} color="var(--accent-teal)" aria-hidden="true" />, true)}
            <div className="bento-stat-val">{data.stats.totalStudents}</div>
            <p className="text-xs muted">Aktif di {data.stats.totalClasses} kelas</p>
          </>
        );
      case 'kpi_average':
        return (
          <>
            {renderWidgetHeader(item, 'Rata-rata Nilai', <Trophy size={16} color="var(--accent-amber)" aria-hidden="true" />, true)}
            <div className="bento-stat-val">{data.stats.averageScore}%</div>
            <p className="text-xs muted">Dari {data.stats.examsThisMonth} paket ujian</p>
          </>
        );
      case 'kpi_pending':
        return (
          <>
            {renderWidgetHeader(item, 'Esai Menunggu', <ClipboardCheck size={16} color="var(--accent-rust)" aria-hidden="true" />, true)}
            <div className="bento-stat-val">{data.stats.pendingEssays}</div>
            <Link href="/grading" className="text-xs" style={{ color: 'var(--accent-rust-ink)', fontWeight: 600 }}>
              Buka antrean koreksi →
            </Link>
          </>
        );
      case 'kpi_classes':
        return (
          <>
            {renderWidgetHeader(item, 'Kelas & Materi', <BookOpen size={16} color="var(--accent-sky)" aria-hidden="true" />, true)}
            <div className="bento-stat-val">
              {data.stats.totalClasses} / {data.stats.totalModules}
            </div>
            <p className="text-xs muted">Kelas aktif &amp; modul terbit</p>
          </>
        );
      case 'live':
        if (!data.liveExam) {
          return (
            <>
              {renderWidgetHeader(item, 'Ujian Live', <Radio size={17} color="var(--ink-muted)" aria-hidden="true" />)}
              <div className="bento-fit" style={{ placeContent: 'center', textAlign: 'center', gap: '0.6rem' }}>
                <p className="secondary">Saat ini tidak ada ujian yang sedang berlangsung.</p>
                <div>
                  <Link href="/exams" className="btn btn-primary btn-sm">
                    Kelola &amp; Mulai Ujian
                  </Link>
                </div>
              </div>
            </>
          );
        }
        return (
          <>
            <div className="between" style={{ gap: '0.5rem' }}>
              <div
                className="row bento-grip"
                tabIndex={0}
                onPointerDown={(e) => startHold(e, item, 'move')}
                onKeyDown={(e) => handleGripKeyDown(e, item)}
              >
                <StatusPill label="Sedang Berlangsung" tone="blue" />
                <span className="text-xs muted truncate">{data.liveExam.className}</span>
              </div>
              <div className="avatar-stack">
                {data.liveExam.participants.map((p) => (
                  <AvatarBadge key={p.id} name={p.name} tone={p.avatar_tone} size="sm" />
                ))}
              </div>
            </div>

            <div className="bento-hero-title">{data.liveExam.title}</div>

            <div className="between text-sm secondary" style={{ flexWrap: 'wrap' }}>
              <span>
                <strong>{data.liveExam.writingCount}</strong> sedang mengerjakan ·{' '}
                <strong>{data.liveExam.finishedCount}</strong> selesai ·{' '}
                <strong style={{ color: data.liveExam.flaggedCount > 0 ? 'var(--accent-rust-ink)' : 'inherit' }}>
                  {data.liveExam.flaggedCount} perlu perhatian
                </strong>
              </span>
              <span className="mono" style={{ fontWeight: 600 }}>
                {data.liveExam.remainingMinutes} mnt tersisa
              </span>
            </div>

            <div className="meter">
              <i style={{ width: `${data.liveExam.progressPercent}%` }} />
            </div>

            <div className="row-wrap" style={{ marginBlockStart: 'auto' }}>
              <Link href="/live" className="btn btn-dark btn-sm">
                <Eye size={15} aria-hidden="true" />
                <span>Pantau Pengawasan Live</span>
              </Link>
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={extendLiveExam}
                disabled={extending}
              >
                <Clock size={15} aria-hidden="true" />
                <span>{extending ? 'Menambah...' : '+10 Menit'}</span>
              </button>
            </div>
          </>
        );
      case 'insights':
        return (
          <>
            {renderWidgetHeader(
              item,
              'Sorotan & Tindak Lanjut',
              <Sparkles size={16} color="var(--accent-sky)" aria-hidden="true" />
            )}
            <div className="bento-fit">
              {data.insights.length === 0 ? (
                <p className="muted text-sm">Semua tugas telah tertangani. Tidak ada sorotan mendesak.</p>
              ) : (
                data.insights.map((ins) => (
                  <Link key={ins.id} href={ins.href} className="insight-item">
                    <div className="between" style={{ gap: '0.5rem' }}>
                      <strong className="text-sm" style={{ color: 'var(--ink-on-dark)' }}>
                        {ins.title}
                      </strong>
                      <ArrowRight size={14} color="var(--accent-sky)" aria-hidden="true" />
                    </div>
                    <span className="text-xs muted">{ins.description}</span>
                    <span className="text-xs" style={{ color: 'var(--accent-sky)', fontWeight: 600 }}>
                      {ins.cta}
                    </span>
                  </Link>
                ))
              )}
            </div>
          </>
        );
      case 'recent':
        return (
          <>
            <div className="between" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
              <div
                className="row bento-grip"
                tabIndex={0}
                onPointerDown={(e) => startHold(e, item, 'move')}
                onKeyDown={(e) => handleGripKeyDown(e, item)}
              >
                <GripHorizontal size={14} opacity={0.5} aria-hidden="true" />
                <h2 className="font-sans-heading" style={{ fontSize: '1rem', fontWeight: 700 }}>
                  Ujian Terbaru
                </h2>
              </div>
              <div className="seg-tabs" role="group" aria-label="Filter status ujian">
                {(
                  [
                    ['all', 'Semua'],
                    ['live', 'Live'],
                    ['scheduled', 'Jadwal'],
                    ['closed', 'Selesai'],
                  ] as const
                ).map(([val, lbl]) => (
                  <button
                    key={val}
                    type="button"
                    aria-pressed={filter === val}
                    onClick={() => setFilter(val)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="bento-fit table-wrapper" tabIndex={0} role="region" aria-label="Tabel ujian terbaru">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Ujian</th>
                    <th>Kelas</th>
                    <th>Siswa</th>
                    <th>Hasil</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredExams.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', color: 'var(--ink-muted)' }}>
                        Tidak ada ujian dengan status ini.
                      </td>
                    </tr>
                  ) : (
                    filteredExams.map((ex) => {
                      const st = examStatusLabel(ex.status);
                      return (
                        <tr key={ex.id}>
                          <th>
                            <Link
                              href={ex.status === 'live' ? '/live' : `/exams/${ex.id}/edit`}
                              style={{ textDecoration: 'underline', textDecorationColor: 'var(--border-strong)' }}
                            >
                              {ex.title}
                            </Link>
                          </th>
                          <td data-label="Kelas" className="secondary">
                            {ex.className}
                          </td>
                          <td data-label="Siswa" className="tabular">
                            {ex.studentCount}
                          </td>
                          <td data-label="Hasil" className="tabular">
                            {ex.averageLabel}
                          </td>
                          <td data-label="Status">
                            <StatusPill label={st.label} tone={st.tone} />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </>
        );
      case 'scores':
        return (
          <>
            {renderWidgetHeader(
              item,
              'Distribusi Skor Kelas',
              <BarChart3 size={16} color="var(--accent-teal)" aria-hidden="true" />
            )}
            <div className="bar-chart" aria-label="Grafik distribusi nilai">
              {data.scoreDistribution.map((bucket) => {
                const heightPct = bucket.count > 0 ? Math.max(12, Math.round((bucket.count / maxBucket) * 100)) : 4;
                return (
                  <div key={bucket.label} className="bar-col">
                    <span className="text-xs mono muted">{bucket.count}</span>
                    <div
                      className={`bar-fill${bucket.count === maxBucket && bucket.count > 0 ? ' is-peak' : ''}`}
                      style={{ height: `${heightPct}%` }}
                      title={`${bucket.label}: ${bucket.count} siswa`}
                    />
                  </div>
                );
              })}
            </div>
            <div className="bar-labels mono">
              {data.scoreDistribution.map((bucket) => (
                <span key={bucket.label}>{bucket.label}</span>
              ))}
            </div>
          </>
        );
      case 'top_students':
        return (
          <>
            {renderWidgetHeader(item, 'Peringkat Siswa', <Trophy size={16} color="var(--accent-amber)" aria-hidden="true" />)}
            <div className="bento-fit">
              {data.topStudents.map((s) => (
                <div key={s.id} className="between" style={{ paddingBlock: '0.2rem' }}>
                  <div className="row" style={{ gap: '0.6rem', minInlineSize: 0 }}>
                    <AvatarBadge name={s.name} tone={s.avatar_tone} size="sm" />
                    <div style={{ minInlineSize: 0 }}>
                      <div className="text-sm truncate" style={{ fontWeight: 600 }}>
                        {s.name}
                      </div>
                      <div className="text-xs muted">
                        {s.className} · {s.attempts} ujian
                      </div>
                    </div>
                  </div>
                  <span className="mono text-sm" style={{ fontWeight: 700, color: 'var(--accent-teal-ink)' }}>
                    {s.averageScore}%
                  </span>
                </div>
              ))}
            </div>
          </>
        );
      case 'module_progress':
        return (
          <>
            {renderWidgetHeader(item, 'Progres Materi', <BookOpen size={16} color="var(--accent-blue)" aria-hidden="true" />)}
            <div className="bento-fit">
              {data.moduleProgress.map((mp) => (
                <div key={mp.classId} className="stack-xs">
                  <div className="between text-xs">
                    <Link href={`/classes/${mp.classId}`} className="truncate" style={{ fontWeight: 600 }}>
                      {mp.className}
                    </Link>
                    <span className="mono muted">{mp.percent}%</span>
                  </div>
                  <div className="meter">
                    <i style={{ width: `${mp.percent}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </>
        );
      case 'proctor_watch':
        return (
          <>
            {renderWidgetHeader(
              item,
              'Monitor Pengawasan',
              <AlertTriangle size={16} color="var(--accent-rust)" aria-hidden="true" />
            )}
            <div className="bento-fit" style={{ alignContent: 'center' }}>
              {data.flaggedSnapshot ? (
                <div className="stack-sm">
                  <div className="row">
                    <AvatarBadge
                      name={data.flaggedSnapshot.studentName}
                      tone={data.flaggedSnapshot.avatar_tone}
                      size="md"
                    />
                    <div>
                      <div style={{ fontWeight: 700 }}>{data.flaggedSnapshot.studentName}</div>
                      <div className="text-xs" style={{ color: 'var(--accent-rust-ink)' }}>
                        {data.flaggedSnapshot.eventCount} catatan aktivitas
                      </div>
                    </div>
                  </div>
                  <p className="text-xs secondary">{data.flaggedSnapshot.lastMessage}</p>
                  <Link href="/live" className="btn btn-rust btn-sm">
                    Tindak Lanjuti Live
                  </Link>
                </div>
              ) : (
                <p className="muted text-sm">Tidak ada siswa yang sedang ditandai.</p>
              )}
            </div>
          </>
        );
      default:
        return null;
    }
  };

  const firstName = data.user.name.replace(/^(Ibu|Pak)\s+/i, '').split(' ')[0];

  return (
    <div>
      <header className="page-head">
        <div>
          {data.activeTerm ? (
            <span className="pill pill-teal" style={{ marginBlockEnd: '0.4rem' }}>
              {data.activeTerm.name}
            </span>
          ) : null}
          <h1>Selamat datang, {firstName}</h1>
          <p>
            {data.liveExam
              ? `1 ujian sedang berlangsung (${data.liveExam.title}), `
              : 'Tidak ada ujian live saat ini, '}
            {data.stats.pendingEssays} jawaban esai menunggu koreksi.
          </p>
        </div>

        <div className="row-wrap">
          <button type="button" className="btn" onClick={() => setDrawerOpen(true)}>
            <SlidersHorizontal size={16} aria-hidden="true" />
            <span>Kelola Widget</span>
          </button>
          <button type="button" className="btn btn-soft" onClick={resetLayout}>
            <RotateCcw size={15} aria-hidden="true" />
            <span>Reset</span>
          </button>
          <button type="button" className="btn btn-dark" onClick={saveLayout} disabled={saving}>
            <Save size={15} aria-hidden="true" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Tata Letak'}</span>
          </button>
          <Link href="/exams" className="btn btn-primary">
            <FileText size={16} aria-hidden="true" />
            <span>Buat Ujian</span>
          </Link>
        </div>
      </header>

      <div
        ref={boardRef}
        className={`bento-board${editing ? ' is-editing' : ''}`}
        style={{ height: `${totalRows * STEP - GAP}px` }}
      >
        {Array.from({ length: totalRows * COLS }, (_, idx) => {
          const x = idx % COLS;
          const y = Math.floor(idx / COLS);
          return (
            <i
              key={`c-${x}-${y}`}
              className="bento-cell"
              style={{
                left: `${x * colWidth}px`,
                top: `${y * STEP}px`,
                width: `${Math.max(0, colWidth - GAP)}px`,
                height: `${ROW}px`,
              }}
            />
          );
        })}

        {activeDrag ? (
          <i
            className="bento-slot"
            style={{
              transform: `translate(${activeDrag.slot.x * colWidth}px, ${activeDrag.slot.y * STEP}px)`,
              width: `${Math.max(0, activeDrag.slot.w * colWidth - GAP)}px`,
              height: `${Math.max(0, activeDrag.slot.h * STEP - GAP)}px`,
            }}
          />
        ) : null}

        {layout.map((item) => {
          const meta = WIDGET_META[item.id];
          if (!meta) return null;
          const isHeld = activeDrag?.id === item.id;
          const tx = isHeld && activeDrag.px !== undefined ? activeDrag.px : item.x * colWidth;
          const ty = isHeld && activeDrag.py !== undefined ? activeDrag.py : item.y * STEP;
          const tw = isHeld && activeDrag.pw !== undefined ? activeDrag.pw : item.w * colWidth - GAP;
          const th = isHeld && activeDrag.ph !== undefined ? activeDrag.ph : item.h * STEP - GAP;

          return (
            <article
              key={item.id}
              className={`bento-widget${meta.dark ? ' is-dark' : ''}${isHeld ? ' is-held' : ''}${isHeld && activeDrag.mode === 'size' ? ' is-sizing' : ''}`}
              style={{
                transform: `translate(${tx}px, ${ty}px)`,
                width: `${Math.max(120, tw)}px`,
                height: `${Math.max(90, th)}px`,
              }}
            >
              {renderWidgetBody(item)}
              <button
                type="button"
                className="bento-handle"
                aria-label={`Ubah ukuran widget ${meta.title}`}
                onPointerDown={(e) => startHold(e, item, 'size')}
                tabIndex={-1}
              />
            </article>
          );
        })}
      </div>

      {drawerOpen ? (
        <>
          <div className="widget-drawer-backdrop" onClick={() => setDrawerOpen(false)} />
          <aside className="widget-drawer" aria-label="Katalog widget dashboard">
            <div className="between">
              <div>
                <h2 style={{ fontSize: '1.25rem' }}>Kelola Widget</h2>
                <p className="text-xs muted">Tambahkan atau aktifkan panel sesuai kebutuhan Anda.</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                aria-label="Tutup panel widget"
                onClick={() => setDrawerOpen(false)}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div className="stack-sm">
              {Object.entries(WIDGET_META).map(([id, meta]) => {
                const active = layout.some((i) => i.id === id);
                return (
                  <div
                    key={id}
                    className="card-subtle between"
                    style={{ gap: '0.65rem', padding: '0.85rem' }}
                  >
                    <div style={{ minInlineSize: 0 }}>
                      <div className="text-sm" style={{ fontWeight: 700 }}>
                        {meta.title}
                      </div>
                      <div className="text-xs muted">{meta.desc}</div>
                    </div>
                    {active ? (
                      <button
                        type="button"
                        className="btn btn-sm btn-soft"
                        onClick={() => removeWidget(id)}
                      >
                        <Check size={14} aria-hidden="true" />
                        <span>Aktif</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => addWidget(id)}
                      >
                        <Plus size={14} aria-hidden="true" />
                        <span>Tambah</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </aside>
        </>
      ) : null}

      {toast ? (
        <div className="toast" role="status" aria-live="polite">
          <Check size={16} color="var(--accent-sky)" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      ) : null}
    </div>
  );
}
