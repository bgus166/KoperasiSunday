'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Landmark, Building2, User, Bell } from 'lucide-react';
import { cn } from '@/lib/utils';

const MEMBER_TABS = [
  { href: '/member', label: 'Beranda', icon: Home },
  { href: '/member/loans', label: 'Pinjaman', icon: Landmark },
  { href: '/member/bank', label: 'Bank', icon: Building2 },
  { href: '/member/profile', label: 'Profil', icon: User },
] as const;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'KS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function MemberShell({
  cooperativeName,
  memberName,
  pendingCount,
  children,
}: {
  cooperativeName: string;
  memberName: string;
  pendingCount: number;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isSubPage = pathname === '/member/loans/new';

  return (
    <div className="min-h-screen bg-background flex justify-center">
      <div className="w-full max-w-md min-h-screen bg-background flex flex-col relative">
        {/* Clean Minimal Circular Top Bar (disembunyikan di sub-halaman yang punya header back sendiri) */}
        {!isSubPage && (
          <header className="sticky top-0 z-30 bg-background/90 backdrop-blur-md px-5 pt-4 pb-2">
            <div className="flex items-center justify-between">
              <Link
                href="/member"
                aria-label={cooperativeName}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-card border border-border/70 shadow-2xs text-xs font-black tracking-tight text-foreground transition hover:bg-accent"
              >
                KS
              </Link>

              <div className="flex items-center gap-2.5">
                <Link
                  href="/member/loans"
                  aria-label="Status pengajuan"
                  className="relative flex h-11 w-11 items-center justify-center rounded-full bg-card border border-border/70 shadow-2xs text-foreground transition hover:bg-accent"
                >
                  <Bell className="h-[18px] w-[18px]" />
                  {pendingCount > 0 && (
                    <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-primary ring-2 ring-card" />
                  )}
                </Link>

                <Link
                  href="/member/profile"
                  aria-label="Profil anggota"
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-sidebar text-sidebar-foreground text-xs font-extrabold shadow-2xs ring-2 ring-card transition hover:opacity-90"
                >
                  {getInitials(memberName)}
                </Link>
              </div>
            </div>
          </header>
        )}

        <main className={cn('flex-1 px-5 pb-28', isSubPage ? 'pt-4' : 'pt-3')}>{children}</main>

        {/* Floating Minimalist Bottom Nav (ikon bersih + titik lime indikator aktif) */}
        <nav
          aria-label="Navigasi Portal Anggota"
          className="fixed bottom-0 left-1/2 -translate-x-1/2 z-40 w-full max-w-md px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          <div className="grid h-16 grid-cols-4 items-center rounded-[26px] border border-border/80 bg-card/95 backdrop-blur-md shadow-lg shadow-sidebar/5 px-2">
            {MEMBER_TABS.map((tab) => {
              const Icon = tab.icon;
              const active =
                tab.href === '/member'
                  ? pathname === '/member'
                  : pathname.startsWith(tab.href);
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  aria-label={tab.label}
                  className={cn(
                    'flex flex-col items-center justify-center gap-1 py-2 transition-colors',
                    active ? 'text-brand-emphasis' : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Icon
                    className={cn(
                      'h-[21px] w-[21px] transition-transform',
                      active && 'scale-105 stroke-[2.3]'
                    )}
                  />
                  <span
                    className={cn(
                      'h-1.5 w-1.5 rounded-full transition-all',
                      active ? 'bg-primary scale-100' : 'bg-transparent scale-0'
                    )}
                  />
                  <span className="sr-only">{tab.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
