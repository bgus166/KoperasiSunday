import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import type { CooperativeSettings, DatabaseStatus } from '../../shared/types';
import { apiFetch } from './lib/api';
import { Toaster } from '@/components/ui/sonner';
import { useI18n } from '@/lib/i18n';
import { LoginView, type AuthUser } from './components/LoginView';
import { AppShell, type NavTab } from './components/AppShell';
import { DashboardPage } from './pages/DashboardPage';
import { MembersPage } from './pages/MembersPage';
import { TransactionsPage } from './pages/TransactionsPage';
import { LoansPage } from './pages/LoansPage';
import { ReportsPage } from './pages/ReportsPage';
import { ImportPage } from './pages/ImportPage';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  const { t } = useI18n();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [settings, setSettings] = useState<CooperativeSettings | null>(null);
  const [dbStatus, setDbStatus] = useState<DatabaseStatus | null>(null);
  const [loanFilterMemberId, setLoanFilterMemberId] = useState<string | undefined>(undefined);

  useEffect(() => {
    apiFetch<{ user: AuthUser }>('/api/auth/me')
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setAuthChecked(true));
  }, []);

  async function loadBootstrap() {
    try {
      const [sRes, dRes] = await Promise.all([
        apiFetch<{ settings: CooperativeSettings }>('/api/settings'),
        apiFetch<{ status: DatabaseStatus }>('/api/database/status'),
      ]);
      setSettings(sRes.settings);
      setDbStatus(dRes.status);
    } catch {
      // ignore if session expired
    }
  }

  useEffect(() => {
    if (user) {
      void loadBootstrap();
    }
  }, [user]);

  async function handleLogout() {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
    setSettings(null);
    setDbStatus(null);
    setActiveTab('dashboard');
    toast.success(t('toastLoggedOut'));
  }

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#F0F0F2] flex items-center justify-center">
        <div className="w-9 h-9 rounded-full border-4 border-[#A9C29D] border-t-[#05110F] animate-spin" />
        <Toaster />
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <LoginView
          onSignedIn={(u) => {
            setUser(u);
            toast.success(`${t('toastWelcome')}, ${u.full_name}`, {
              description: `${t('toastSignedInAs')} ${u.role.toUpperCase()}`,
            });
          }}
        />
        <Toaster />
      </>
    );
  }

  return (
    <>
      <AppShell
      user={user}
      activeTab={activeTab}
      onSelectTab={(tab) => {
        if (tab !== 'loans') setLoanFilterMemberId(undefined);
        setActiveTab(tab);
      }}
      onLogout={handleLogout}
      dbStatus={dbStatus}
      cooperativeName={settings?.cooperative_name || 'Koperasi Sunday'}
    >
      {activeTab === 'dashboard' && <DashboardPage onNavigate={setActiveTab} />}
      {activeTab === 'members' && (
        <MembersPage
          user={user}
          settings={settings}
          onInspectMemberLoans={(memberId) => {
            setLoanFilterMemberId(memberId);
            setActiveTab('loans');
          }}
        />
      )}
      {activeTab === 'transactions' && <TransactionsPage user={user} settings={settings} />}
      {activeTab === 'loans' && (
        <LoansPage initialMemberId={loanFilterMemberId} settings={settings} />
      )}
      {activeTab === 'reports' && <ReportsPage settings={settings} />}
      {activeTab === 'import' && user.role === 'admin' && <ImportPage />}
      {activeTab === 'settings' && (
        <SettingsPage
          user={user}
          settings={settings}
          dbStatus={dbStatus}
          onSettingsUpdated={setSettings}
          onRefreshDbStatus={() => void loadBootstrap()}
        />
      )}
      </AppShell>
      <Toaster />
    </>
  );
}

export default App;
