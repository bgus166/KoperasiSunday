import React, { useState } from 'react';
import { toast } from 'sonner';
import { Lock, ShieldCheck, FileSpreadsheet, ArrowRight, AlertCircle } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { LanguageSwitcher, useI18n } from '@/lib/i18n';
import type { UserRole } from '../../../shared/types';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Separator } from '@/components/ui/separator';

export interface AuthUser {
  user_id: string;
  username: string;
  full_name: string;
  role: UserRole;
}

export function LoginView({ onSignedIn }: { onSignedIn: (user: AuthUser) => void }) {
  const { t } = useI18n();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      onSignedIn(res.user);
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('toastLoginFailed');
      setError(msg);
      toast.error(t('toastLoginFailed'), { description: msg });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4 md:p-8">
      <Card className="w-full max-w-5xl grid md:grid-cols-12 rounded-3xl overflow-hidden shadow-2xl border-border">
        {/* Left Dark Green Fintech Panel */}
        <div className="md:col-span-6 bg-[#05110F] text-white p-8 md:p-11 flex flex-col justify-between relative overflow-hidden">
          <div
            className="absolute -right-24 -top-24 w-72 h-72 rounded-full opacity-20 pointer-events-none"
            style={{ background: 'radial-gradient(circle, #4DCA05 0%, transparent 70%)' }}
          />
          <div
            className="absolute -left-20 -bottom-24 w-64 h-64 rounded-full opacity-20 pointer-events-none"
            style={{ background: 'radial-gradient(circle, #A9C29D 0%, transparent 70%)' }}
          />

          <div className="relative z-10">
            <div className="inline-flex items-center gap-2.5 rounded-full bg-white/10 border border-white/15 px-3.5 py-1.5 text-xs font-medium text-[#A9C29D] mb-8">
              <span className="w-2 h-2 rounded-full bg-[#4DCA05]" />
              {t('portalBadge')}
            </div>

            <div className="flex items-center gap-3 mb-5">
              <div className="w-11 h-11 rounded-2xl bg-[#4DCA05] text-[#05110F] flex items-center justify-center font-black text-xl shadow-lg shadow-[#4DCA05]/25">
                KS
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight">Koperasi Sunday</h1>
                <p className="text-xs text-[#A9C29D]">{t('brandSubtitle')}</p>
              </div>
            </div>

            <p className="text-sm text-white/75 leading-relaxed max-w-md mt-4">
              {t('loginHeroDesc')}
            </p>
          </div>

          <div className="relative z-10 space-y-3 mt-10 pt-6 border-t border-white/10">
            <div className="flex items-center gap-3 text-xs text-white/80">
              <div className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center text-[#4DCA05]">
                <FileSpreadsheet className="w-4 h-4" />
              </div>
              <div>
                <div className="font-semibold text-white">{t('gsPrimaryTitle')}</div>
                <div className="text-white/60">{t('gsPrimaryDesc')}</div>
              </div>
            </div>
            <div className="flex items-center gap-3 text-xs text-white/80">
              <div className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center text-[#A9C29D]">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <div className="font-semibold text-white">{t('privateRoleTitle')}</div>
                <div className="text-white/60">{t('privateRoleDesc')}</div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Sign-in Form */}
        <div className="md:col-span-6 p-8 md:p-11 flex flex-col justify-center bg-card">
          <div className="max-w-sm w-full mx-auto">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <Lock className="w-3.5 h-3.5 text-[#4DCA05]" />
                {t('authorizedSignIn')}
              </div>
              <LanguageSwitcher tone="light" />
            </div>

            <h2 className="text-2xl font-bold text-foreground">{t('welcomeBack')}</h2>
            <p className="text-sm text-muted-foreground mt-1 mb-7">{t('loginSubtitle')}</p>

            {error && (
              <Alert variant="destructive" className="mb-5">
                <AlertCircle />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="login-username">{t('username')}</Label>
                <Input
                  id="login-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={t('usernamePlaceholder')}
                  autoComplete="username"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="login-password">{t('password')}</Label>
                <Input
                  id="login-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('passwordPlaceholder')}
                  autoComplete="current-password"
                  required
                />
              </div>

              <Button type="submit" size="lg" disabled={loading} className="w-full mt-2">
                {loading ? t('signingIn') : t('signInBtn')}
                <ArrowRight className="w-4 h-4" />
              </Button>
            </form>

            <Separator className="my-6" />

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2.5">
                {t('quickDemoTitle')}
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setUsername('admin');
                    setPassword('admin123');
                  }}
                  className="h-auto flex-col items-start py-2.5 px-3 bg-[#F8F9F8]"
                >
                  <span className="text-xs font-bold text-foreground">{t('roleAdmin')}</span>
                  <span className="text-[11px] font-normal text-muted-foreground">admin / admin123</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setUsername('clerk');
                    setPassword('clerk123');
                  }}
                  className="h-auto flex-col items-start py-2.5 px-3 bg-[#F8F9F8]"
                >
                  <span className="text-xs font-bold text-foreground">{t('roleClerk')}</span>
                  <span className="text-[11px] font-normal text-muted-foreground">clerk / clerk123</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
