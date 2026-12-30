'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  LayoutGrid,
  LogOut,
  Menu,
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
  const headerRef = useRef<HTMLElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const [isWide, setIsWide] = useState(true);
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
          { href: '/live', label: 'Pengawasan Live', icon: Radio },
          { href: '/grading', label: 'Koreksi & Nilai', icon: ClipboardCheck },
        ]
      : [
          { href: '/dashboard', label: 'Beranda', icon: LayoutGrid },
          { href: '/classes', label: 'Kelas & Materi', icon: BookOpen },
          { href: '/results', label: 'Hasil Ujian', icon: Trophy },
          { href: '/report-card', label: 'Rapor', icon: FileSpreadsheet },
        ];

  const roleLabel = user.role === 'admin' ? 'Admin' : user.role === 'teacher' ? 'Guru' : 'Siswa';

  useEffect(() => {
    const header = headerRef.current;
    const inner = innerRef.current;
    const menu = menuRef.current;
    if (!header || !inner || !menu) return;

    let lastHeaderWidth = header.clientWidth;

    const measure = (force = false) => {
      if (!force && !header.classList.contains('is-wide') && header.clientWidth <= lastHeaderWidth) {
        return;
      }
      lastHeaderWidth = header.clientWidth;

      const wasOpen = (() => {
        try {
          return menu.matches(':popover-open');
        } catch {
          return false;
        }
      })();

      header.classList.add('is-measuring');
      header.classList.add('is-wide');
      menu.removeAttribute('popover');

      const fits = inner.scrollWidth <= inner.clientWidth + 1;
      if (fits) {
        setIsWide(true);
      } else {
        header.classList.remove('is-wide');
        menu.setAttribute('popover', 'auto');
        setIsWide(false);
        if (wasOpen && typeof menu.showPopover === 'function') {
          try {
            menu.showPopover();
          } catch {
            // ignore
          }
        }
      }
      requestAnimationFrame(() => header.classList.remove('is-measuring'));
    };

    measure(true);
    const ro = new ResizeObserver(() => measure(false));
    ro.observe(header);
    ro.observe(menu);
    return () => ro.disconnect();
  }, [user.role]);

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

  const closeMenuIfNarrow = () => {
    const menu = menuRef.current;
    if (!isWide && menu && typeof menu.hidePopover === 'function') {
      try {
        menu.hidePopover();
      } catch {
        // ignore
      }
    }
  };

  return (
    <div>
      <header ref={headerRef} className="site-header is-wide no-print">
        <div ref={innerRef} className="header-inner">
          <Link href={user.role === 'admin' ? '/admin' : '/dashboard'} className="brand-link">
            <span className="brand-badge">
              <BrandMark size={19} />
            </span>
            <span>Lentera</span>
            <span className="brand-subtitle">{roleLabel}</span>
          </Link>

          <nav className="site-nav" aria-label="Navigasi utama">
            <button
              className="menu-button"
              type="button"
              popoverTarget="lentera-site-menu"
              popoverTargetAction="toggle"
              aria-controls="lentera-site-menu"
            >
              <Menu size={18} aria-hidden="true" />
              <span>Menu</span>
            </button>

            <ul ref={menuRef} id="lentera-site-menu" className="site-menu">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      onClick={closeMenuIfNarrow}
                    >
                      <Icon size={16} aria-hidden="true" />
                      <span>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="header-actions">
            {user.role === 'teacher' ? (
              <Link
                href="/grading?tab=analytics"
                className="icon-btn analytics-shortcut"
                title="Analitik Nilai"
                aria-label="Analitik Nilai"
              >
                <BarChart3 size={17} aria-hidden="true" />
              </Link>
            ) : null}
            <Link href="/profile" className="user-pill" title="Pengaturan Profil">
              <AvatarBadge name={user.name} tone={user.avatar_tone} size="sm" />
              <span className="user-pill-name">{user.name.split(' ').slice(0, 2).join(' ')}</span>
            </Link>
            <button
              type="button"
              className="icon-btn"
              onClick={handleLogout}
              disabled={loggingOut}
              title="Keluar"
              aria-label="Keluar dari akun"
            >
              <LogOut size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main className="container page-shell">{children}</main>
    </div>
  );
}
