'use client';

import { useActionState, useState } from 'react';
import { Eye, EyeOff, Loader2, ShieldCheck } from 'lucide-react';
import { loginWithUsernameAction, type LoginActionState } from '@/features/auth/actions';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';

const initialState: LoginActionState = {};

export function LoginForm({
  supabaseReady,
  inactiveNotice,
}: {
  supabaseReady: boolean;
  inactiveNotice?: boolean;
}) {
  const [state, formAction, isPending] = useActionState(loginWithUsernameAction, initialState);
  const [showPassword, setShowPassword] = useState(false);

  return (
    <Card className="rounded-[28px] border-border/70 shadow-sm">
      <CardHeader>
        <CardTitle>Masuk ke Akun</CardTitle>
        <CardDescription>
          Gunakan username (cth: bagus016) dan password Anda.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-4">
          {!supabaseReady && (
            <Alert variant="warning" className="rounded-2xl">
              <AlertDescription>
                Environment Supabase (<code>.env.local</code>) belum terpasang. UI siap dijalankan setelah URL dan API Key Supabase diisi.
              </AlertDescription>
            </Alert>
          )}

          {inactiveNotice && (
            <Alert variant="destructive" className="rounded-2xl">
              <AlertDescription>
                Akun Anda sedang berstatus non-aktif. Silakan hubungi pengurus koperasi.
              </AlertDescription>
            </Alert>
          )}

          {state.error && (
            <Alert variant="destructive" className="rounded-2xl">
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-2">
            <Label htmlFor="username">Username</Label>
            <Input
              id="username"
              name="username"
              placeholder="cth: bagus016"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              required
              disabled={isPending}
              className="h-11 rounded-2xl"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <div className="relative">
              <Input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                placeholder="Masukkan password"
                autoComplete="current-password"
                required
                disabled={isPending}
                className="h-11 rounded-2xl pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <Button
            type="submit"
            variant="dark"
            size="mobile"
            className="w-full rounded-full h-12"
            disabled={isPending}
          >
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Memeriksa akun...</span>
              </>
            ) : (
              <span>Masuk</span>
            )}
          </Button>

          <div className="flex items-center justify-center gap-1.5 pt-1 text-xs text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5 text-brand-emphasis" />
            <span>Lupa password? Hubungi pengurus koperasi.</span>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
