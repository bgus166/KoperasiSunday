'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isSupabaseConfigured } from '@/lib/auth/session';

const loginSchema = z.object({
  username: z
    .string()
    .trim()
    .min(2, 'Username wajib diisi.')
    .transform((val) => val.toLowerCase()),
  password: z.string().min(1, 'Password wajib diisi.'),
});

export interface LoginActionState {
  error?: string;
}

export async function loginWithUsernameAction(
  _prevState: LoginActionState,
  formData: FormData
): Promise<LoginActionState> {
  if (!isSupabaseConfigured()) {
    return {
      error:
        'Konfigurasi Supabase belum diisi di .env.local. Silakan lengkapi NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, dan SUPABASE_SECRET_KEY.',
    };
  }

  const parsed = loginSchema.safeParse({
    username: formData.get('username'),
    password: formData.get('password'),
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? 'Periksa kembali username dan password Anda.',
    };
  }

  const { username, password } = parsed.data;
  const hasSecretKey = Boolean(
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
  );

  if (!hasSecretKey) {
    return {
      error: 'SUPABASE_SECRET_KEY belum diatur di environment server.',
    };
  }

  const adminClient = createAdminClient();

  // 1. Cari username di tabel members atau admin_users
  const [{ data: memberAccount }, { data: adminAccount }] = await Promise.all([
    adminClient
      .from('members')
      .select('id, auth_user_id, status')
      .eq('username', username)
      .maybeSingle(),
    adminClient
      .from('admin_users')
      .select('id, auth_user_id, status')
      .eq('username', username)
      .maybeSingle(),
  ]);

  const targetAccount = adminAccount ?? memberAccount;
  const targetDestination = adminAccount ? '/admin' : '/member';

  if (!targetAccount || targetAccount.status !== 'active' || !targetAccount.auth_user_id) {
    return { error: 'Username atau password salah, atau akun sedang tidak aktif.' };
  }

  // 2. Ambil email auth user berdasarkan auth_user_id untuk login via Supabase Auth
  const { data: authLookup, error: authLookupError } = await adminClient.auth.admin.getUserById(
    targetAccount.auth_user_id
  );

  const authEmail = authLookup?.user?.email;
  if (authLookupError || !authEmail) {
    return { error: 'Akun autentikasi belum terhubung. Hubungi pengurus koperasi.' };
  }

  // 3. Sign in dengan @supabase/ssr agar session cookie tersimpan aman
  const supabase = await createClient();
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: authEmail,
    password,
  });

  if (signInError) {
    return { error: 'Username atau password salah, atau akun sedang tidak aktif.' };
  }

  redirect(targetDestination);
}

export async function logoutAction() {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect('/login');
}
