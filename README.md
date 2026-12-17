# Koperasi Sunday v2

Aplikasi manajemen koperasi karyawan dengan **2 sisi terpisah** — **Portal Anggota (Mobile-First)** dan **Dashboard Pengurus (Desktop-First)** — dibangun di atas **Next.js (App Router)**, **Supabase (PostgreSQL + Auth + RLS)**, **Tailwind CSS v4**, dan **shadcn/ui** dengan sistem **Color Token 3-Layer**.

## Fitur Utama

### Portal Anggota (`/member/*`)
- **Login Terpadu (`/login`)**: Menggunakan `username` (format `nama + urutan gabung`, cth: `bagus016`) dan password.
- **Beranda Anggota**: Hero Lime Balance Card untuk Total Saldo Simpanan, Pinjaman Aktif, Estimasi Potongan Bulan Ini, CTA *Ajukan Pinjaman*, dan daftar aktivitas terbaru.
- **Pengajuan & Pinjaman**: Input nominal dengan `CurrencyInput` (auto pemisah titik `Rp2.000.000`), pilihan tenor, simulasi bunga flat otomatis, validasi batas maksimal & rekening tujuan, serta tracking progres tenor terbayar.
- **Data Bank**: Pilihan bank searchable (`Combobox`), terkunci otomatis (*read-only*) saat rekening dipakai pengajuan/pinjaman aktif (dijaga di UI & trigger database).
- **Profil & Akun**: Identitas anggota, info iuran bulanan dinamis, edit No. WhatsApp & Ganti Password melalui *Bottom Sheet*.

### Dashboard Pengurus (`/admin/*`)
- **RBAC Permission Matrix**: 4 preset role (`Super Admin`, `Approver`, `Finance`, `Viewer / HRD`) + kemampuan mengatur izin granular & menambah custom role.
- **Dashboard Overview**: KPI kas koperasi, *Action Queue* (Butuh Approve, Siap Transfer, Hampir Lunas), serta grafik Recharts (Tren Potongan & Perbandingan Departemen).
- **Pengajuan Pinjaman**: 4 status (`Butuh Approve` → `Siap Transfer` → `Ditransfer` → `Ditolak`), warning otomatis jika pemohon masih punya pinjaman aktif, **Bulk Approve / Bulk Transfer** via checkbox, tombol **Batal Transfer**, dan kolom **Aksi** sticky kanan.
- **Daftar Anggota**: Tambah anggota (*auto-generate* `KS-XXX`, username `nama+urutan`, & password sementara), Reset Password User, serta Import Excel (`.xlsx`).
- **Pinjaman & Potongan Gaji HRD**: Generate draft bulanan otomatis (`Iuran Wajib + Cicilan Aktif`), `MonthPicker`, **Export Excel (ExcelJS)** & **Export PDF (`@react-pdf/renderer`)**, serta finalisasi periode yang otomatis menaikkan saldo simpanan & progres tenor pinjaman.
- **Setting & Audit**: Atur suku bunga flat, iuran bulanan, maksimal pinjaman, pilihan tenor, Master Departemen, manajemen pengurus, dan Activity Log.

## Setup Lokal

1. **Install dependency**:
   ```bash
   npm install
   ```
2. **Jalankan migrasi SQL di Supabase SQL Editor** secara berurutan:
   - `supabase/migrations/0001_initial_schema.sql`
   - `supabase/migrations/0002_rls_policies.sql`
3. **Salin `.env.example` menjadi `.env.local`** lalu isi `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, dan `SUPABASE_SECRET_KEY`.
4. **(Opsional) Seed akun uji coba**:
   ```bash
   node --env-file=.env.local scripts/seed-test-member.mjs
   ```
5. **Jalankan development server**:
   ```bash
   npm run dev
   ```

## Pedoman Desain & Color Token
Seluruh aturan komponen dan sistem warna terpusat di [`DESIGN.md`](./DESIGN.md) dan [`src/styles/tokens.css`](./src/styles/tokens.css).

## Deployment
- **Vercel**: Langsung deploy dari branch GitHub dengan mengisi 3 environment variables Supabase.
- **Docker / VPS**: `next.config.ts` sudah mengaktifkan `output: 'standalone'` untuk memudahkan migrasi ke container Node.js mandiri kapan saja.
