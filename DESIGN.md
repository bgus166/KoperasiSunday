# DESIGN.md — Pedoman Gaya & Sistem Desain Koperasi Sunday v2

Dokumen ini menjadi pedoman wajib untuk menjaga konsistensi tampilan antara **Portal User (Mobile-First)** dan **Dashboard Pengurus (Desktop-First)** dengan karakter **Modern Fintech: Tegas, Bersih, dan Terbaca Cepat**.

---

## 1. Prinsip Desain Utama
1. **Satu Sumber Warna (Zero Hardcoded Hex)**: Tidak boleh ada hex warna (`#...`) di dalam komponen TSX/CSS halaman. Seluruh warna wajib mengambil dari token semantik di `src/styles/tokens.css`.
2. **Kontras Tinggi & Ramah Angka Keuangan**: Latar kanvas abu-abu lembut (`--neutral-canvas`), kartu putih bersih (`--neutral-card`), dan tinta gelap pekat (`--brand-dark`). Semua nominal Rupiah dan hitungan tenor wajib memakai `tabular-nums`.
3. **Mode & Bahasa**: **Light Mode** saja *(dengan sidebar gelap khas di Dashboard Pengurus)* dan **Bahasa Indonesia** secara menyeluruh.
4. **Dua Ergonomi, Satu DNA**:
   - **Portal User**: Mobile-first, area sentuh nyaman (`min-height: 44px`), navigasi bawah (*bottom nav*), kartu vertikal ringkas.
   - **Dashboard Pengurus**: Desktop-first, padat informasi namun lega (`max-width 1440px`), sidebar gelap tetap (*sticky*), dan tabel data terstruktur.

---

## 2. Sistem Color Token (3-Layer)

Cukup ubah bagian **Layer 1** di `src/styles/tokens.css` untuk mengganti tema warna seluruh aplikasi secara serentak.

### Layer 1 — Brand & Palette Primitives
| Token | Nilai Default | Peran Visual |
| :--- | :--- | :--- |
| `--brand-primary` | `#B4E61C` | Bright Fintech Lime: Hero Balance Card, CTA utama, indikator aktif *(ubah ke `#4DCA05` kapan saja jika ingin hijau neon v1)* |
| `--brand-primary-hover` | `#A2D40F` | Hover tombol utama |
| `--brand-primary-text` | `#3F5E00` | Teks hijau kontras tinggi di atas latar terang |
| `--brand-dark` | `#0A0D0C` | Deep Ink: teks utama, active pill, sidebar pengurus, tombol gelap |
| `--brand-dark-elevated` | `#1B2220` | Hover tombol gelap / elemen dark bertingkat |
| `--brand-secondary` | `#A9C29D` | Sage: aksen sekunder & seri grafik kedua |
| `--brand-secondary-hover` | `#97B48A` | Hover tombol sekunder |
| `--brand-tint` | `#F1F7E1` | Hover lembut & sorotan baris halus |
| `--neutral-canvas` | `#F4F5F3` | Latar belakang utama halaman |
| `--neutral-card` | `#FFFFFF` | Latar kartu, modal, popover |
| `--neutral-subtle` | `#F7F8F6` | Latar input form & item daftar lembut |
| `--neutral-border` | `#E8EAE6` | Garis pemisah & border kartu |
| `--neutral-input` | `#DDE1DA` | Border input form |
| `--neutral-muted-text` | `#656E6A` | Teks sekunder, label, caption |

### Layer 2 — Token Status (Khusus Alur Pinjaman & Periode)
| Status Bisnis | Token Warna | Latar Lembut | Keterangan Pakai |
| :--- | :--- | :--- | :--- |
| **Pending / Warning** | `--status-warning` (`#D97706`) | `--status-warning-soft` (`#FFFBEB`) | Menunggu approve, warning pinjaman aktif, draft periode |
| **Siap Transfer / Info** | `--status-info` (`#0284C7`) | `--status-info-soft` (`#F0F9FF`) | Pengajuan sudah di-approve, menunggu transfer manual |
| **Aktif / Sukses / Lunas** | `--status-success` (`#4DCA05`) | `--status-success-soft` (`#F4FCEB`) | Sudah ditransfer, pinjaman aktif/lunas, periode final *(teks pakai `--status-success-text` `#1F5A00`)* |
| **Ditolak / Error** | `--status-danger` (`#EA1C09`) | `--status-danger-soft` (`#FEF2F2`) | Pengajuan ditolak, validasi error, aksi hapus/non-aktif |

### Layer 3 — Chart Tokens (Recharts)
- `--chart-savings-principal`: `var(--brand-dark)`
- `--chart-savings-mandatory`: `var(--brand-secondary)`
- `--chart-loan-installment`: `var(--brand-primary)`
- `--chart-alert`: `var(--status-danger)`

---

## 3. Tipografi & Aturan Angka

- **Font Stack**: `'Plus Jakarta Sans Variable', 'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif` (self-hosted via `@fontsource-variable/plus-jakarta-sans` agar build & Docker tidak bergantung jaringan eksternal).
- **Format Mata Uang & Tanggal (Indonesia)**:
  - Rupiah: **`Rp2.000.000`** (tanpa spasi setelah `Rp`, pemisah ribuan titik `.`, tanpa desimal `,00` agar ringkas & tidak perlu menghitung nol).
  - Tanggal tampilan: `16 Des 2026` (ringkas) atau `16 Desember 2026` (detail).
  - Periode gaji: `Desember 2026`.

---

## 4. Standar Komponen UI (`shadcn/ui` + Shared)

1. **Hierarki Tombol (`Button`)**: `default` (Bright Lime `bg-primary`), `dark` (Deep Ink `bg-sidebar`), `outline`, `destructive`, `ghost`. Maksimal **1 aksi utama** per area layar.
2. **Input Nominal (`CurrencyInput`)**: Wajib memakai `CurrencyInput` dengan prefix `Rp`, pemisah ribuan **titik otomatis (`.`)** secara *real-time* saat mengetik, `inputMode="numeric"` di HP, `tabular-nums`, dan menyimpan nilai integer bersih.
3. **Dropdown (`Select` & `Combobox`)**: Opsi pendek memakai `shadcn/ui` **`Select`**; daftar panjang atau butuh cari (Nama Bank, Pilih Anggota) memakai **`Combobox`** (**`Popover` + `cmdk`**).
4. **Date Picker & Month Picker**:
   - Tanggal harian memakai **`DatePicker`** (`Popover` + `Calendar` berbasis `react-day-picker` + `date-fns` locale `id`, `captionLayout="dropdown"`).
   - Periode bulanan (Potongan Gaji) memakai **`MonthPicker`** (`Popover` dengan navigasi tahun & grid 12 bulan Indonesia).
5. **Badge (`StatusBadge`)**: Soft pill tanpa border tebal (`rounded-lg px-2.5 py-1 text-xs font-semibold`) terpusat untuk status pinjaman/pengajuan/periode di seluruh Portal User & Dashboard Pengurus.
6. **Bottom Sheet & Snackbar (Portal User Mobile)**: Edit data sekunder di Profil (*Nomor WhatsApp*, *Ganti Password*) memakai **`BottomSheet`** slide-up dengan *handle bar* dan feedback **Snackbar (`top-center`)**.
7. **Standar Tabel Admin (Gaya TailAdmin Basic Table 2)**:
   - **Kartu Menyatu**: `overflow-hidden rounded-2xl border border-border bg-card shadow-xs` dengan header toolbar di dalam kartu (judul + jumlah data di kiri; **Search input** + tombol **Filter Popover** di kanan).
   - **Header & Baris Lega**: `<thead>` berlatar `bg-surface-subtle` dengan label **Title Case** (`text-xs font-medium text-muted-foreground`), padding lega (`px-6 py-3.5` header / `px-6 py-4` baris), pemisah `divide-y divide-border/70`, hover lembut `hover:bg-surface-subtle/60`.
   - **Checkbox Terintegrasi & Bulk Action**: Untuk tabel yang mendukung aksi massal (*Pengajuan Pinjaman*), checkbox berada langsung di Kolom 1 bersama kode pengajuan (`flex items-center gap-3`) + *Bulk Action Bar* saat ≥ 1 baris terpilih.
   - **Identitas & Kolom Aksi Sticky**: Tabel admin tidak memakai avatar/foto profil (cukup nama + kode/departemen agar ringkas). Kolom **`Catatan`** selalu dipisah dari kolom **`Tanggal`**. Kolom **`Aksi`** di sisi kanan dibuat **`sticky right-0`** dengan latar buram (`bg-card`) dan border kiri halus agar pengurus tidak perlu scroll horizontal untuk klik aksi.
   - **Format Kode Ringkas**: Kode pengajuan memakai format singkat **`PJ-0001`**, kode anggota **`KS-001`**.
   - **Responsive Desktop vs Mobile**: Desktop (`md+`) menampilkan tabel horizontal; Mobile (`< md`) otomatis beralih ke daftar kartu/list vertikal di dalam container yang sama (`divide-y`).
