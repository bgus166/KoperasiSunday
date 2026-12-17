'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  FileCheck2,
  Users,
  Landmark,
  ReceiptText,
  Settings,
  Menu,
  X,
  Shield,
  LogOut,
} from 'lucide-react';
import type { AdminPermission } from '@/types/database';
import { logoutAction } from '@/features/auth/actions';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  requiredAnyPermissions: AdminPermission[];
  badgeCount?: number;
}

export function AdminShell({
  cooperativeName,
  adminName,
  roleName,
  permissions,
  pendingApplicationsCount,
  children,
}: {
  cooperativeName: string;
  adminName: string;
  roleName: string;
  permissions: AdminPermission[];
  pendingApplicationsCount: number;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: NavItem[] = [
    {
      href: '/admin',
      label: 'Dashboard',
      icon: LayoutDashboard,
      requiredAnyPermissions: ['dashboard.view'],
    },
    {
      href: '/admin/applications',
      label: 'Pengajuan Pinjaman',
      icon: FileCheck2,
      requiredAnyPermissions: ['applications.view', 'applications.approve', 'applications.transfer'],
      badgeCount: pendingApplicationsCount,
    },
    {
      href: '/admin/members',
      label: 'Daftar Anggota',
      icon: Users,
      requiredAnyPermissions: ['members.view', 'members.manage'],
    },
    {
      href: '/admin/loans',
      label: 'Pinjaman',
      icon: Landmark,
      requiredAnyPermissions: ['loans.view'],
    },
    {
      href: '/admin/payroll',
      label: 'Potongan Gaji & HRD',
      icon: ReceiptText,
      requiredAnyPermissions: ['payroll.view', 'payroll.finalize'],
    },
    {
      href: '/admin/settings',
      label: 'Setting & Audit',
      icon: Settings,
      requiredAnyPermissions: ['settings.manage', 'roles.manage'],
    },
  ];

  const visibleNav = navItems.filter((item) =>
    item.requiredAnyPermissions.some((perm) => permissions.includes(perm))
  );

  const sidebarContent = (
    <div className="flex h-full w-64 flex-col bg-sidebar text-sidebar-foreground select-none">
      <div className="flex items-center justify-between border-b border-sidebar-border px-5 pt-6 pb-5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sidebar-primary text-sidebar-primary-foreground font-black text-base shadow-md shadow-sidebar-primary/25">
            KS
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold leading-tight truncate">{cooperativeName}</div>
            <div className="text-[11px] text-sidebar-secondary-text mt-0.5">
              Dashboard Pengurus
            </div>
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground"
          aria-label="Tutup navigasi"
        >
          <X className="h-5 w-5" />
        </Button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === '/admin' ? pathname === '/admin' : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                'flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition',
                active
                  ? 'bg-sidebar-primary text-sidebar-primary-foreground shadow-md shadow-sidebar-primary/20'
                  : 'text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground'
              )}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {Boolean(item.badgeCount && item.badgeCount > 0) && (
                <span
                  className={cn(
                    'flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-extrabold tabular-nums',
                    active
                      ? 'bg-sidebar text-sidebar-foreground'
                      : 'bg-sidebar-primary text-sidebar-primary-foreground'
                  )}
                >
                  {item.badgeCount}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="p-4 space-y-3">
        <Separator className="bg-sidebar-border" />
        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="min-w-0">
            <div className="text-xs font-bold text-sidebar-foreground truncate">{adminName}</div>
            <div className="flex items-center gap-1 text-[11px] text-sidebar-secondary-text mt-0.5">
              <Shield className="h-3 w-3 shrink-0" />
              <span className="truncate">{roleName}</span>
            </div>
          </div>
          <form action={logoutAction}>
            <Button
              type="submit"
              variant="ghost"
              size="icon"
              title="Keluar"
              aria-label="Keluar dari akun pengurus"
              className="bg-sidebar-accent text-sidebar-foreground/80 hover:bg-status-danger/25 hover:text-sidebar-foreground"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </form>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      <aside className="hidden lg:block shrink-0 sticky top-0 h-screen no-print">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print">
          <div className="relative z-10">{sidebarContent}</div>
          <div
            className="flex-1 bg-sidebar/55 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between gap-2 bg-sidebar px-4 py-3 text-sidebar-foreground shadow-sm no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setMobileOpen(true)}
              className="bg-sidebar-accent text-sidebar-foreground hover:bg-sidebar-accent/80"
              aria-label="Buka navigasi"
            >
              <Menu className="h-5 w-5" />
            </Button>
            <span className="font-bold text-sm truncate">{cooperativeName}</span>
          </div>
          <Badge variant="default" className="text-[11px] shrink-0">
            {roleName}
          </Badge>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
