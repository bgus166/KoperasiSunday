import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !secretKey) {
  console.error(
    'Error: Pastikan NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SECRET_KEY sudah diisi di .env.local.'
  );
  process.exit(1);
}

const supabase = createClient(url, secretKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function ensureAuthUser(email, password) {
  const { data: created, error: createErr } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (!createErr && created?.user) {
    return created.user.id;
  }

  // Jika user sudah ada, cari berdasarkan email
  const { data: listed, error: listErr } = await supabase.auth.admin.listUsers();
  if (listErr) throw listErr;
  const existing = listed.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
  if (!existing) {
    throw createErr ?? new Error(`Gagal membuat atau menemukan auth user ${email}`);
  }
  return existing.id;
}

async function main() {
  console.log('Memulai seed akun uji coba Koperasi Sunday...');

  // 1. Pastikan departemen contoh tersedia
  const { data: dept, error: deptErr } = await supabase
    .from('departments')
    .upsert({ name: 'Engineering', is_active: true }, { onConflict: 'name' })
    .select('id')
    .single();
  if (deptErr) throw deptErr;

  // 2. Buat akun Member uji coba: bagus016 / password123
  const memberEmail = 'bagus016@member.koperasisunday.local';
  const memberAuthId = await ensureAuthUser(memberEmail, 'password123');

  const { data: member, error: memberErr } = await supabase
    .from('members')
    .upsert(
      {
        auth_user_id: memberAuthId,
        member_code: 'KS-016',
        username: 'bagus016',
        full_name: 'Bagus',
        department_id: dept.id,
        join_date: '2026-01-15',
        whatsapp_number: '081234567890',
        status: 'active',
      },
      { onConflict: 'username' }
    )
    .select('id')
    .single();
  if (memberErr) throw memberErr;

  // 3. Buat periode & transaksi simpanan contoh agar Beranda menampilkan saldo awal
  const { data: period, error: periodErr } = await supabase
    .from('payroll_periods')
    .upsert(
      {
        period_key: '2026-12',
        status: 'finalized',
        total_members: 1,
        total_savings_amount: 120000,
        total_installments_amount: 0,
        finalized_at: new Date().toISOString(),
        notes: 'Seed awal uji coba Portal User',
      },
      { onConflict: 'period_key' }
    )
    .select('id')
    .single();
  if (periodErr) throw periodErr;

  const { count: txCount } = await supabase
    .from('transactions')
    .select('id', { count: 'exact', head: true })
    .eq('member_id', member.id);

  if (!txCount || txCount === 0) {
    const { error: txErr } = await supabase.from('transactions').insert([
      {
        period_id: period.id,
        member_id: member.id,
        transaction_type: 'principal_savings',
        amount: 100000,
        status: 'finalized',
        notes: 'Simpanan pokok awal',
      },
      {
        period_id: period.id,
        member_id: member.id,
        transaction_type: 'mandatory_savings',
        amount: 20000,
        status: 'finalized',
        notes: 'Iuran wajib Desember 2026',
      },
    ]);
    if (txErr) throw txErr;
  }

  // 4. Buat akun Super Admin awal: admin / admin123 (siap untuk fase Dashboard Pengurus)
  const { data: superRole, error: roleErr } = await supabase
    .from('admin_roles')
    .select('id')
    .eq('code', 'super_admin')
    .single();
  if (roleErr) throw roleErr;

  const adminEmail = 'admin@admin.koperasisunday.local';
  const adminAuthId = await ensureAuthUser(adminEmail, 'admin123');

  const { error: adminErr } = await supabase.from('admin_users').upsert(
    {
      auth_user_id: adminAuthId,
      username: 'admin',
      full_name: 'Super Admin',
      role_id: superRole.id,
      status: 'active',
    },
    { onConflict: 'username' }
  );
  if (adminErr) throw adminErr;

  console.log('Seed selesai!');
  console.log('- Akun Member : username "bagus016" | password "password123"');
  console.log('- Akun Admin  : username "admin"    | password "admin123"');
}

main().catch((err) => {
  console.error('Gagal menjalankan seed:', err);
  process.exit(1);
});
