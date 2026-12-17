import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/auth/session';
import { LoginForm } from '@/features/auth/components/LoginForm';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const supabaseReady = isSupabaseConfigured();

  if (supabaseReady) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const [{ data: adminRow }, { data: memberRow }] = await Promise.all([
        supabase
          .from('admin_users')
          .select('id')
          .eq('auth_user_id', user.id)
          .eq('status', 'active')
          .maybeSingle(),
        supabase
          .from('members')
          .select('id')
          .eq('auth_user_id', user.id)
          .eq('status', 'active')
          .maybeSingle(),
      ]);

      if (adminRow) redirect('/admin');
      if (memberRow) redirect('/member');
    }
  }

  return (
    <main className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground font-black text-lg shadow-sm shadow-primary/25">
            KS
          </div>
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-foreground">
            Koperasi Sunday
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Masuk ke Portal Anggota atau Dashboard Pengurus
          </p>
        </div>

        <LoginForm
          supabaseReady={supabaseReady}
          inactiveNotice={params.error === 'inactive'}
        />
      </div>
    </main>
  );
}
