import { createClient } from '@supabase/supabase-js';

/**
 * Client server-side khusus dengan Secret / Service Role Key.
 * HANYA boleh dipanggil di Server Actions atau Route Handlers terotorisasi
 * (misal: membuat user anggota baru & reset password).
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !secretKey) {
    throw new Error(
      'Variabel environment NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SECRET_KEY belum diatur.'
    );
  }

  return createClient(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
