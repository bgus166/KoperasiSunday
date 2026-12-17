import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import type { CooperativeSettingsMap, Member } from '@/types/database';

export interface MemberSessionContext {
  authUserId: string;
  member: Member & { department_name: string };
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  );
}

/**
 * Ambil sesi anggota aktif yang sedang login.
 * Jika belum login atau akun bukan anggota aktif, langsung redirect.
 */
export async function requireMemberSession(): Promise<MemberSessionContext> {
  if (!isSupabaseConfigured()) {
    redirect('/login');
  }

  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect('/login');
  }

  const { data: memberRow } = await supabase
    .from('members')
    .select('*, departments(name)')
    .eq('auth_user_id', user.id)
    .maybeSingle();

  if (!memberRow) {
    // Cek apakah user ini justru akun pengurus
    const { data: adminRow } = await supabase
      .from('admin_users')
      .select('id')
      .eq('auth_user_id', user.id)
      .eq('status', 'active')
      .maybeSingle();

    if (adminRow) {
      redirect('/admin');
    }
    redirect('/login');
  }

  if (memberRow.status !== 'active') {
    await supabase.auth.signOut();
    redirect('/login?error=inactive');
  }

  const deptRel = memberRow.departments as { name?: string } | { name?: string }[] | null;
  const departmentName = Array.isArray(deptRel)
    ? deptRel[0]?.name ?? '-'
    : deptRel?.name ?? '-';

  const { departments: _ignored, ...memberData } = memberRow;

  return {
    authUserId: user.id,
    member: {
      ...(memberData as Member),
      department_name: departmentName,
    },
  };
}

/**
 * Ambil seluruh pengaturan koperasi dari tabel `cooperative_settings`.
 */
export async function getCooperativeSettings(): Promise<CooperativeSettingsMap> {
  const defaults: CooperativeSettingsMap = {
    cooperative_name: 'Koperasi Sunday',
    monthly_mandatory_savings: 20000,
    principal_savings_default: 100000,
    loan_interest_rate_pct: 8,
    max_loan_amount: 10000000,
    available_tenors: [3, 6, 10, 12],
  };

  if (!isSupabaseConfigured()) return defaults;

  const supabase = await createClient();
  const { data: rows } = await supabase.from('cooperative_settings').select('key, value');

  if (!rows) return defaults;

  for (const row of rows) {
    switch (row.key) {
      case 'cooperative_name':
        if (typeof row.value === 'string') defaults.cooperative_name = row.value;
        break;
      case 'monthly_mandatory_savings':
        if (typeof row.value === 'number') defaults.monthly_mandatory_savings = row.value;
        break;
      case 'principal_savings_default':
        if (typeof row.value === 'number') defaults.principal_savings_default = row.value;
        break;
      case 'loan_interest_rate_pct':
        if (typeof row.value === 'number') defaults.loan_interest_rate_pct = row.value;
        break;
      case 'max_loan_amount':
        if (typeof row.value === 'number') defaults.max_loan_amount = row.value;
        break;
      case 'available_tenors':
        if (Array.isArray(row.value)) {
          const parsed = row.value
            .map((v) => Number(v))
            .filter((v) => Number.isInteger(v) && v > 0);
          if (parsed.length > 0) defaults.available_tenors = parsed;
        }
        break;
    }
  }

  return defaults;
}
