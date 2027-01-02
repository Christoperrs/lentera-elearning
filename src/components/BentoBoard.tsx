'use client';

import Link from 'next/link';
import { createPortal } from 'react-dom';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Check,
  ClipboardCheck,
  Clock,
  Eye,
  FileText,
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
  stat?: boolean;
  paletteIcon?: typeof BarChart3;
}

const COLS = 12;
const GAP = 16;
const ROW = 125;
const STEP = ROW + GAP;

const WIDGET_META: Record<string, WidgetMeta> = {
  live: {
    title: 'Ujian Live',
    desc: 'Pantau timer dan jumlah peserta aktif',
    defaultSize: [6, 2],
    min: [5, 2],
  },
  kpi_students: {
    title: 'Total Siswa',
    desc: 'Ringkasan siswa terdaftar di semua kelas',
    defaultSize: [3, 1],
    min: [2, 1],
    stat: true,
  },
  kpi_pending: {
    title: 'Esai Menunggu',
    desc: 'Antrean jawaban esai menunggu nilai guru',
    defaultSize: [3, 1],
    min: [2, 1],
    stat: true,
  },
  kpi_average: {
    title: 'Rata-rata Nilai',
    desc: 'Skor rata-rata seluruh ujian terkoreksi',
    defaultSize: [3, 1],
    min: [2, 1],
    stat: true,
  },
  kpi_classes: {
    title: 'Kelas & Materi',
    desc: 'Jumlah kelas aktif dan modul terbit',
    defaultSize: [3, 1],
    min: [2, 1],
    dark: true,
    stat: true,
  },
  recent: {
    title: 'Ujian Terbaru',
    desc: 'Daftar dan filter status ujian kelas',
    defaultSize: [8, 4],
    min: [5, 2],
  },
  insights: {
    title: 'Sorotan Lentera',
    desc: 'Tindakan prioritas dari data kelas nyata',
    defaultSize: [4, 4],
    min: [3, 2],
    dark: true,
  },
  scores: {
    title: 'Distribusi Nilai',
    desc: 'Grafik batang rentang nilai kelas',
    defaultSize: [5, 2],
    min: [4, 2],
    paletteIcon: BarChart3,
  },
  top_students: {
    title: 'Peringkat Siswa',
    desc: 'Siswa dengan rata-rata tertinggi',
    defaultSize: [4, 2],
    min: [3, 2],
    paletteIcon: Trophy,
  },
  module_progress: {
    title: 'Progres Materi',
    desc: 'Penyelesaian modul tiap kelas',
    defaultSize: [4, 2],
    min: [3, 2],
    paletteIcon: BookOpen,
  },
  proctor_watch: {
    title: 'Pengawasan',
    desc: 'Pantau siswa perlu perhatian',
    defaultSize: [3, 2],
    min: [2, 2],
    paletteIcon: AlertTriangle,
  },
};

const PALETTE_IDS = ['scores', 'top_students', 'module_progress', 'proctor_watch'];

const DEFAULT_LAYOUT: BentoLayoutItem[] = [
  { id: 'live', x: 0, y: 0, w: 6, h: 2 },
  { id: 'kpi_students', x: 6, y: 0, w: 3, h: 1 },
  { id: 'kpi_pending', x: 9, y: 0, w: 3, h: 1 },
  { id: 'kpi_average', x: 6, y: 1, w: 3, h: 1 },
  { id: 'kpi_classes', x: 9, y: 1, w: 3, h: 1 },
  { id: 'recent', x: 0, y: 2, w: 8, h: 4 },
  { id: 'insights', x: 8, y: 2, w: 4, h: 4 },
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

function splitHeroTitle(title: string): [string, string] {
  const colonIdx = title.indexOf(':');
  if (colonIdx > 0 && colonIdx < title.length - 1) {
    return [title.slice(0, colonIdx).trim(), title.slice(colonIdx + 1).trim()];
  }
  const words = title.trim().split(/\s+/);
  if (words.length <= 1) return [title, ''];
  return [words.slice(0, -1).join(' '), words[words.length - 1]];
}

export function BentoBoard() {
  const [data, setData] = useState<TeacherDashboardData | null>(null);
  const [layout, setLayout] = useState<BentoLayoutItem[]>(DEFAULT_LAYOUT);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [paletteSlot, setPaletteSlot] = useState<HTMLElement | null>(null);
  const [filter, setFilter] = useState<'all' | 'live' | 'scheduled' | 'closed' | 'draft'>('all');
  const [toast, setToast] = useState('');
  const [saving, setSaving] = useState(false);
  const [extending, setExtending] = useState(false);

  const boardRef = useRef<HTMLDivElement>(null);
  const [boardWidth, setBoardWidth] = useState(1120);
  const [boardReady, setBoardReady] = useState(false);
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
    setPaletteSlot(document.getElementById('lentera-sidebar-palette'));
  }, []);

  useEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    const update = () => setBoardWidth(el.clientWidth || 1120);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    const raf = requestAnimationFrame(() => {
      requestAnimationFrame(() => setBoardReady(true));
    });
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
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
      showToast('Tata letak tersimpan.');
    } catch {
      showToast('Gagal menyimpan tata letak.');
    } finally {
      setSaving(false);
    }
  };

  const resetLayout = async () => {
    await fetch('/api/layout', { method: 'DELETE' });
    setLayout(DEFAULT_LAYOUT);
    showToast('Tata letak dikembalikan.');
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
      <div className="stack">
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

  const renderStatWidget = (
    item: BentoLayoutItem,
    label: string,
    value: React.ReactNode,
    note: React.ReactNode,
    iconEl: React.ReactNode,
    isDark = false
  ) => (
    <>
      <div className="row" style={{ gap: 8 }}>
        <h2
          className="bento-grip truncate"
          tabIndex={0}
          role="group"
          aria-label={`Geser widget ${label}`}
          onPointerDown={(e) => startHold(e, item, 'move')}
          onKeyDown={(e) => handleGripKeyDown(e, item)}
          style={{ fontSize: 14, lineHeight: '20px', fontWeight: 400 }}
        >
          {label}
        </h2>
        <button
          type="button"
          className="bento-remove-btn"
          title="Sembunyikan widget"
          aria-label={`Sembunyikan widget ${label}`}
          onClick={() => removeWidget(item.id)}
        >
          <X size={13} aria-hidden="true" />
        </button>
        <span className={`dot dot-sm push ${isDark ? 'dot-accent' : 'dot-soft'}`}>
          {iconEl}
        </span>
      </div>
      <strong className="bento-stat-val">{value}</strong>
      <p className="muted truncate">{note}</p>
    </>
  );

  const renderWidgetHeader = (item: BentoLayoutItem, label: string, iconEl?: React.ReactNode) => (
    <div className="row" style={{ gap: 8 }}>
      <h2
        className="bento-grip row truncate"
        tabIndex={0}
        role="group"
        aria-label={`Geser widget ${label}`}
        onPointerDown={(e) => startHold(e, item, 'move')}
        onKeyDown={(e) => handleGripKeyDown(e, item)}
        style={{ gap: 10, minInlineSize: 0 }}
      >
        {iconEl}
        <span className="truncate">{label}</span>
      </h2>
      <button
        type="button"
        className="bento-remove-btn push"
        title="Sembunyikan widget"
        aria-label={`Sembunyikan widget ${label}`}
        onClick={() => removeWidget(item.id)}
      >
        <X size={13} aria-hidden="true" />
      </button>
    </div>
  );

  const examRowIcon = (status: string) => {
    if (status === 'live') return { cls: 'pill-blue', Icon: Radio };
    if (status === 'scheduled') return { cls: 'pill-muted', Icon: Clock };
    if (status === 'closed') return { cls: 'pill-teal', Icon: Check };
    return { cls: 'pill-rust', Icon: Sparkles };
  };

  const renderWidgetBody = (item: BentoLayoutItem) => {
    switch (item.id) {
      case 'kpi_students':
        return renderStatWidget(
          item,
          'Total Siswa',
          data.stats.totalStudents,
          `Aktif di ${data.stats.totalClasses} kelas`,
          <Users size={16} strokeWidth={1.7} aria-hidden="true" />
        );
      case 'kpi_average':
        return renderStatWidget(
          item,
          'Rata-rata Nilai',
          `${data.stats.averageScore}%`,
          `Dari ${data.stats.examsThisMonth} paket ujian`,
          <Trophy size={16} strokeWidth={1.7} aria-hidden="true" />
        );
      case 'kpi_pending':
        return renderStatWidget(
          item,
          'Esai Menunggu',
          data.stats.pendingEssays,
          <Link href="/grading" style={{ color: 'var(--accent-rust-ink)', fontWeight: 500 }}>
            Periksa antrean koreksi
          </Link>,
          <ClipboardCheck size={16} strokeWidth={1.7} aria-hidden="true" />
        );
      case 'kpi_classes':
        return renderStatWidget(
          item,
          'Kelas & Materi',
          `${data.stats.totalClasses} / ${data.stats.totalModules}`,
          'Kelas aktif & modul terbit',
          <BookOpen size={16} strokeWidth={1.7} aria-hidden="true" />,
          true
        );
      case 'live': {
        if (!data.liveExam) {
          return (
            <>
              {renderWidgetHeader(item, 'Ujian Live')}
              <div className="bento-fit" style={{ justifyContent: 'center', alignItems: 'center', textAlign: 'center', gap: 12 }}>
                <p className="muted">Saat ini tidak ada ujian yang sedang berlangsung.</p>
                <Link href="/exams" className="btn btn-dark btn-sm">
                  Kelola &amp; Mulai Ujian
                </Link>
              </div>
            </>
          );
        }
        const [prefix, pillText] = splitHeroTitle(data.liveExam.title);
        return (
          <>
            <div className="row" style={{ gap: 8 }}>
              <StatusPill label="Sedang Live" tone="dark" />
              <span className="pill pill-muted truncate">{data.liveExam.className}</span>
              <span className="avatar-stack push">
                {data.liveExam.participants.map((p) => (
                  <AvatarBadge key={p.id} name={p.name} tone={p.avatar_tone} size="md" />
                ))}
              </span>
            </div>

            <h2
              className="bento-grip bento-hero-title truncate"
              tabIndex={0}
              onPointerDown={(e) => startHold(e, item, 'move')}
              onKeyDown={(e) => handleGripKeyDown(e, item)}
            >
              {prefix} {pillText ? <span className="hero-pill">{pillText}</span> : null}
            </h2>

            <div className="row" style={{ fontSize: 16, marginBlockStart: 'auto' }}>
              <span>
                {data.liveExam.writingCount} mengerjakan · {data.liveExam.finishedCount} selesai
                {data.liveExam.flaggedCount > 0 ? (
                  <span style={{ color: 'var(--accent-rust-ink)', fontWeight: 500 }}>
                    {' '}· {data.liveExam.flaggedCount} perlu perhatian
                  </span>
                ) : null}
              </span>
              <span className="push tabular muted">{data.liveExam.remainingMinutes} mnt tersisa</span>
            </div>

            <div className="meter">
              <i style={{ width: `${data.liveExam.progressPercent}%` }} />
            </div>

            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <Link href="/live" className="btn btn-dark">
                <Eye size={18} strokeWidth={1.65} aria-hidden="true" />
                <span>Pantau Live</span>
              </Link>
              <button
                type="button"
                className="btn btn-soft"
                onClick={extendLiveExam}
                disabled={extending}
              >
                <Clock size={18} strokeWidth={1.65} aria-hidden="true" />
                <span>{extending ? 'Menambah...' : '+10 Menit'}</span>
              </button>
            </div>
          </>
        );
      }
      case 'insights':
        return (
          <>
            {renderWidgetHeader(
              item,
              'Sorotan Lentera',
              <span className="dot dot-sm dot-accent">
                <Sparkles size={16} strokeWidth={1.7} aria-hidden="true" />
              </span>
            )}
            <div className="bento-fit">
              {data.insights.length === 0 ? (
                <div className="insight-item">
                  <h3 style={{ fontSize: 16, lineHeight: '24px', fontWeight: 500, color: '#fff' }}>Semua terkendali</h3>
                  <p className="muted" style={{ fontSize: 14, lineHeight: '20px' }}>Tidak ada tugas mendesak saat ini.</p>
                </div>
              ) : (
                data.insights.map((ins) => (
                  <Link key={ins.id} href={ins.href} className="insight-item">
                    <h3 style={{ fontSize: 16, lineHeight: '24px', fontWeight: 500, color: '#fff' }}>
                      {ins.title}
                    </h3>
                    <p className="muted" style={{ fontSize: 14, lineHeight: '20px', fontWeight: 400 }}>
                      {ins.description}
                    </p>
                  </Link>
                ))
              )}
            </div>
            <Link href="/grading" className="btn btn-white" style={{ flex: 'none' }}>
              Tinjau Soal &amp; Koreksi
            </Link>
          </>
        );
      case 'recent':
        return (
          <>
            <div className="row" style={{ flexWrap: 'wrap', gap: 10 }}>
              <h2
                className="bento-grip"
                tabIndex={0}
                onPointerDown={(e) => startHold(e, item, 'move')}
                onKeyDown={(e) => handleGripKeyDown(e, item)}
              >
                Ujian Terbaru
              </h2>
              <div className="seg-tabs push" role="group" aria-label="Filter status ujian">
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

            <div className="exam-list-head">
              <span>Ujian</span>
              <span>Kelas</span>
              <span>Siswa</span>
              <span>Hasil</span>
              <span>Status</span>
            </div>

            <div className="bento-fit" style={{ gap: 4 }}>
              {filteredExams.length === 0 ? (
                <p className="muted" style={{ textAlign: 'center', padding: '24px 0' }}>
                  Tidak ada ujian dengan status ini.
                </p>
              ) : (
                filteredExams.map((ex) => {
                  const st = examStatusLabel(ex.status);
                  const { cls, Icon } = examRowIcon(ex.status);
                  return (
                    <Link
                      key={ex.id}
                      href={ex.status === 'live' ? '/live' : `/exams/${ex.id}/edit`}
                      className="exam-list-row"
                    >
                      <span className="row" style={{ minInlineSize: 0, gap: 12 }}>
                        <span className={`dot pill ${cls}`}>
                          <Icon size={17} strokeWidth={1.7} aria-hidden="true" />
                        </span>
                        <span style={{ minInlineSize: 0 }}>
                          <span style={{ display: 'block', fontSize: 16, lineHeight: '24px', fontWeight: 500 }} className="truncate">
                            {ex.title}
                          </span>
                          <span className="muted truncate" style={{ display: 'block', fontSize: 14, lineHeight: '20px' }}>
                            {st.label}
                          </span>
                        </span>
                      </span>
                      <span className="truncate" style={{ fontSize: 14 }}>{ex.className}</span>
                      <span className="tabular" style={{ fontSize: 14 }}>{ex.studentCount}</span>
                      <span className="tabular muted" style={{ fontSize: 14 }}>{ex.averageLabel}</span>
                      <span>
                        <StatusPill label={st.label} tone={st.tone} />
                      </span>
                    </Link>
                  );
                })
              )}
            </div>
          </>
        );
      case 'scores':
        return (
          <>
            <div className="row" style={{ gap: 8 }}>
              <h2
                className="bento-grip truncate"
                tabIndex={0}
                onPointerDown={(e) => startHold(e, item, 'move')}
                onKeyDown={(e) => handleGripKeyDown(e, item)}
              >
                Distribusi Nilai
              </h2>
              <span className="pill pill-blue push">Rata-rata {data.stats.averageScore}%</span>
              <button
                type="button"
                className="bento-remove-btn"
                title="Sembunyikan widget"
                aria-label="Sembunyikan widget Distribusi Nilai"
                onClick={() => removeWidget(item.id)}
              >
                <X size={13} aria-hidden="true" />
              </button>
            </div>
            <div className="bar-chart" aria-label="Grafik distribusi nilai">
              {data.scoreDistribution.map((bucket, i) => {
                const heightPct = bucket.count > 0 ? Math.max(12, Math.round((bucket.count / maxBucket) * 92)) : 4;
                return (
                  <div key={bucket.label} className="bar-col">
                    <div
                      className={`bar-fill${bucket.count === maxBucket && bucket.count > 0 ? ' is-peak' : ''}`}
                      style={{ height: `${heightPct}%`, animationDelay: `${i * 0.05}s` }}
                      title={`${bucket.label}: ${bucket.count} siswa`}
                    />
                  </div>
                );
              })}
            </div>
            <div className="bar-labels">
              {data.scoreDistribution.map((bucket) => (
                <span key={bucket.label}>{bucket.label}</span>
              ))}
            </div>
          </>
        );
      case 'top_students':
        return (
          <>
            {renderWidgetHeader(item, 'Peringkat Siswa')}
            <div className="bento-fit">
              {data.topStudents.map((s) => (
                <div key={s.id} className="row" style={{ gap: 12 }}>
                  <AvatarBadge name={s.name} tone={s.avatar_tone} size="md" />
                  <div style={{ minInlineSize: 0 }}>
                    <div style={{ fontSize: 15, fontWeight: 500 }} className="truncate">{s.name}</div>
                    <div className="muted text-xs truncate">{s.className}</div>
                  </div>
                  <span className="push tabular" style={{ fontSize: 15, fontWeight: 500 }}>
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
            {renderWidgetHeader(item, 'Progres Materi')}
            <div className="bento-fit">
              {data.moduleProgress.map((mp) => (
                <div key={mp.classId} className="stack-xs">
                  <div className="between text-xs">
                    <Link href={`/classes/${mp.classId}`} className="truncate" style={{ fontWeight: 500, fontSize: 14 }}>
                      {mp.className}
                    </Link>
                    <span className="tabular muted">{mp.percent}%</span>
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
            {renderWidgetHeader(item, 'Monitor Pengawasan')}
            <div className="bento-fit" style={{ justifyContent: 'center' }}>
              {data.flaggedSnapshot ? (
                <div className="stack-sm">
                  <div className="row">
                    <AvatarBadge
                      name={data.flaggedSnapshot.studentName}
                      tone={data.flaggedSnapshot.avatar_tone}
                      size="md"
                    />
                    <div style={{ minInlineSize: 0 }}>
                      <div style={{ fontWeight: 600 }} className="truncate">{data.flaggedSnapshot.studentName}</div>
                      <div className="text-xs" style={{ color: 'var(--accent-rust-ink)' }}>
                        {data.flaggedSnapshot.eventCount} catatan aktivitas
                      </div>
                    </div>
                  </div>
                  <p className="text-xs muted">{data.flaggedSnapshot.lastMessage}</p>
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

  const sidebarPalette = (
    <div className="side-palette">
      <p className="muted" style={{ paddingInline: 8, fontSize: 14 }}>Widget</p>
      {PALETTE_IDS.map((id) => {
        const meta = WIDGET_META[id];
        const Icon = meta.paletteIcon || BarChart3;
        const active = layout.some((i) => i.id === id);
        return (
          <button
            key={id}
            type="button"
            className="side-palette-btn"
            disabled={active}
            onClick={() => addWidget(id)}
          >
            <span className="dot">
              <Icon size={18} strokeWidth={1.65} aria-hidden="true" />
            </span>
            <span style={{ minInlineSize: 0 }}>
              <b>{meta.title}</b>
              <span className="muted" style={{ fontSize: 14 }}>{meta.defaultSize.join(' × ')} sel</span>
            </span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div>
      {paletteSlot ? createPortal(sidebarPalette, paletteSlot) : null}

      <header className="page-head">
        <div>
          <h1>Selamat datang, {firstName}</h1>
          <p>
            {data.activeTerm ? `${data.activeTerm.name} · ` : ''}
            {data.liveExam ? '1 ujian berlangsung' : 'Tidak ada ujian live'},{' '}
            {data.stats.pendingEssays} esai menunggu
          </p>
        </div>

        <div className="row" style={{ gap: 8, flexWrap: 'wrap', flexShrink: 0 }}>
          <button
            type="button"
            className="btn mobile-widget-btn"
            onClick={() => setDrawerOpen(true)}
          >
            <SlidersHorizontal size={16} aria-hidden="true" />
            <span>Widget</span>
          </button>
          <button type="button" className="btn desktop-only-btn" onClick={resetLayout}>
            <RotateCcw size={16} strokeWidth={1.7} aria-hidden="true" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            className="btn btn-dark desktop-only-btn"
            onClick={saveLayout}
            disabled={saving}
          >
            <Save size={16} strokeWidth={1.7} aria-hidden="true" />
            <span>{saving ? 'Menyimpan...' : 'Simpan tata letak'}</span>
          </button>
          <Link href="/exams" className="btn btn-primary">
            <FileText size={16} strokeWidth={1.7} aria-hidden="true" />
            <span>Buat ujian</span>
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
              className={`bento-widget${!boardReady ? ' no-motion' : ''}${meta.stat ? ' is-stat' : ''}${meta.dark ? ' is-dark' : ''}${isHeld ? ' is-held' : ''}${isHeld && activeDrag.mode === 'size' ? ' is-sizing' : ''}`}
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
                <h2>Kelola Widget</h2>
                <p className="text-xs muted">Aktifkan panel sesuai kebutuhan Anda.</p>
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
                    style={{ gap: 10, padding: 14 }}
                  >
                    <div style={{ minInlineSize: 0 }}>
                      <div style={{ fontSize: 14.5, fontWeight: 600 }}>{meta.title}</div>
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
                        className="btn btn-sm btn-dark"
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
          <Check size={16} color="var(--blue-pop)" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      ) : null}
    </div>
  );
}
