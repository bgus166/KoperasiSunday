import React, { useState } from 'react';
import {
  LayoutDashboard,
  Users,
  Wallet,
  Landmark,
  FileBarChart2,
  FileUp,
  Settings,
  LogOut,
  Menu,
  X,
  Database,
  Shield,
} from 'lucide-react';
import type { DatabaseStatus } from '../../../shared/types';
import type { AuthUser } from './LoginView';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { LanguageSwitcher, useI18n, type TranslationKey } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export type NavTab =
  | 'dashboard'
  | 'members'
  | 'transactions'
  | 'loans'
  | 'reports'
  | 'import'
  | 'settings';

const NAV_ITEMS: Array<{
  id: NavTab;
  labelKey: TranslationKey;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}> = [
  { id: 'dashboard', labelKey: 'navDashboard', icon: LayoutDashboard },
  { id: 'members', labelKey: 'navMembers', icon: Users },
  { id: 'transactions', labelKey: 'navTransactions', icon: Wallet },
  { id: 'loans', labelKey: 'navLoans', icon: Landmark },
  { id: 'reports', labelKey: 'navReports', icon: FileBarChart2 },
  { id: 'import', labelKey: 'navImport', icon: FileUp, adminOnly: true },
  { id: 'settings', labelKey: 'navSettings', icon: Settings },
];

export function AppShell({
  user,
  activeTab,
  onSelectTab,
  onLogout,
  dbStatus,
  cooperativeName,
  children,
}: {
  user: AuthUser;
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onLogout: () => void;
  dbStatus: DatabaseStatus | null;
  cooperativeName: string;
  children: React.ReactNode;
}) {
  const { t } = useI18n();
  const [mobileOpen, setMobileOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => !item.adminOnly || user.role === 'admin');

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#05110F] text-white w-64 select-none">
      {/* Brand */}
      <div className="px-5 pt-6 pb-5 flex items-center justify-between border-b border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#4DCA05] text-[#05110F] flex items-center justify-center font-black text-base shrink-0 shadow-md shadow-[#4DCA05]/25">
            KS
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold leading-tight">{cooperativeName}</div>
            <div className="text-[11px] text-[#A9C29D] mt-0.5">{t('coopFinance')}</div>
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden text-white/70 hover:text-white hover:bg-white/10"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </Button>
      </div>

      {/* Nav Links */}
      <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectTab(item.id);
                setMobileOpen(false);
              }}
              className={cn(
                'w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer',
                active
                  ? 'bg-[#4DCA05] text-[#05110F] shadow-md shadow-[#4DCA05]/20'
                  : 'text-white/75 hover:bg-white/8 hover:text-white'
              )}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{t(item.labelKey)}</span>
            </button>
          );
        })}
      </nav>

      {/* Language, Database & User Footer */}
      <div className="p-4 space-y-3">
        <Separator className="bg-white/10" />
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-white/60 uppercase tracking-wider">
            Bahasa / Lang
          </span>
          <LanguageSwitcher tone="dark" />
        </div>

        <div className="rounded-xl bg-white/6 border border-white/10 px-3 py-2.5">
          <div className="flex items-center gap-2 text-[11px] font-semibold text-[#A9C29D]">
            <Database className="w-3.5 h-3.5 text-[#4DCA05]" />
            <span>
              {dbStatus?.mode === 'google_sheets' ? t('gsLive') : t('localWorkbook')}
            </span>
          </div>
          <div className="text-[10px] text-white/55 mt-0.5 truncate">
            {dbStatus?.connected ? t('dbConnectedSub') : t('dbCheckingSub')}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="min-w-0">
            <div className="text-xs font-bold text-white truncate">{user.full_name}</div>
            <div className="flex items-center gap-1 text-[11px] text-[#A9C29D]">
              <Shield className="w-3 h-3" />
              <span>{user.role === 'admin' ? t('roleAdmin') : t('roleClerk')}</span>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onLogout}
            title={t('signOutTitle')}
            className="bg-white/8 text-white/75 hover:bg-[#EA1C09]/25 hover:text-white"
          >
            <LogOut className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block shrink-0 sticky top-0 h-screen no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="relative z-10">{sidebarContent}</div>
          <div
            className="flex-1 bg-[#05110F]/55 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile Top Header */}
        <header className="lg:hidden sticky top-0 z-30 bg-[#05110F] text-white px-4 py-3 flex items-center justify-between gap-2 shadow-sm no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setMobileOpen(true)}
              className="bg-white/10 text-white hover:bg-white/20 hover:text-white shrink-0"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </Button>
            <span className="font-bold text-sm truncate">{cooperativeName}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <LanguageSwitcher tone="dark" />
            <Badge
              variant="success"
              className="capitalize bg-[#4DCA05]/20 text-[#4DCA05] border-[#4DCA05]/30"
            >
              {user.role === 'admin' ? t('roleAdmin') : t('roleClerk')}
            </Badge>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
