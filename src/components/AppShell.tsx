'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  BookOpen,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  LayoutGrid,
  LogOut,
  Radio,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import { BrandMark } from './BrandMark';
import { AvatarBadge } from './AvatarBadge';
import type { SessionUser } from '@/lib/types';

export function AppShell({
  user,
  children,
}: {
  user: SessionUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  const navItems =
    user.role === 'admin'
      ? [
          { href: '/admin', label: 'Panel Sekolah', icon: ShieldCheck },
          { href: '/classes', label: 'Semua Kelas', icon: BookOpen },
        ]
      : user.role === 'teacher'
      ? [
          { href: '/dashboard', label: 'Ringkasan', icon: LayoutGrid },
          { href: '/classes', label: 'Kelas & Materi', icon: BookOpen },
          { href: '/exams', label: 'Ujian', icon: FileText },
          { href: '/live', label: 'Ujian Live', icon: Radio },
          { href: '/grading', label: 'Koreksi & Nilai', icon: ClipboardCheck },
        ]
      : [
          { href: '/dashboard', label: 'Beranda', icon: LayoutGrid },
          { href: '/classes', label: 'Kelas & Materi', icon: BookOpen },
          { href: '/results', label: 'Hasil Ujian', icon: Trophy },
          { href: '/report-card', label: 'Rapor', icon: FileSpreadsheet },
        ];

  const roleLabel = user.role === 'admin' ? 'Admin' : user.role === 'teacher' ? 'Guru' : 'Siswa';
  const shortName = user.name.replace(/^(Ibu|Pak|Bpk\.|Dr\.|Prof\.)\s+/i, '').split(' ')[0];

  const handleLogout = async () => {
    setLoggingOut(true);
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  };

  const isActive = (href: string) => {
    if (href === '/dashboard' || href === '/admin') return pathname === href;
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div className="app-shell">
      <aside className="side no-print">
        <Link href={user.role === 'admin' ? '/admin' : '/dashboard'} className="side-brand">
          <span className="side-brand-icon">
            <BrandMark size={22} />
          </span>
          <span>Lentera</span>
        </Link>

        <nav className="side-nav" aria-label="Navigasi utama">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className="side-nav-link"
                aria-current={active ? 'page' : undefined}
              >
                <Icon size={18} strokeWidth={1.65} aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* BentoBoard portals its Widget palette here on /dashboard */}
        <div id="lentera-sidebar-palette" className="side-palette-slot" />

        <div className="side-footer">
          <Link href="/profile" className="side-user-pill" title="Pengaturan Profil">
            <AvatarBadge name={user.name} tone={user.avatar_tone} size="sm" />
            <span className="side-user-meta">
              <span className="side-user-name">{shortName}</span>
              <span className="side-user-role">{roleLabel}</span>
            </span>
          </Link>
          <button
            type="button"
            className="icon-btn"
            onClick={handleLogout}
            disabled={loggingOut}
            title="Keluar"
            aria-label="Keluar dari akun"
          >
            <LogOut size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </aside>

      <main className="app-main">{children}</main>
    </div>
  );
}
