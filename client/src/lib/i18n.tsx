import React, { createContext, useContext, useEffect, useState } from 'react';
import { Globe } from 'lucide-react';
import type { LocaleCode } from '../../../shared/formatters';
import { cn } from '@/lib/utils';

export type Language = LocaleCode;

const STORAGE_KEY = 'koperasi_lang';

const TRANSLATIONS = {
  id: {
    // Common
    all: 'Semua',
    allMonths: 'Semua Bulan',
    allYears: 'Semua Tahun',
    allPeriods: 'Semua Periode',
    allDepartments: 'Semua Unit / Payroll',
    allStatuses: 'Semua Status',
    allTypes: 'Semua Jenis',
    allMembers: 'Semua Anggota',
    allReconciliation: 'Semua Rekonsiliasi',
    filters: 'Filter',
    actions: 'Aksi',
    cancel: 'Batal',
    save: 'Simpan',
    saving: 'Menyimpan...',
    notes: 'Catatan',
    status: 'Status',
    period: 'Periode',
    date: 'Tanggal',
    amount: 'Nominal',
    member: 'Anggota',
    department: 'Unit / Payroll',
    createdDate: 'Tanggal Dibuat',
    lastUpdated: 'Terakhir Diperbarui',
    back: 'Kembali',
    confirm: 'Konfirmasi',
    active: 'Aktif',
    inactive: 'Nonaktif',
    draft: 'Draf',
    reviewed: 'Ditinjau',
    finalized: 'Final',
    voided: 'Dibatalkan',
    reconciled: 'Terekonsiliasi',
    needsReview: 'Perlu Review',
    mismatch: 'Selisih',
    nearingEnd: 'Hampir Lunas',
    paidOff: 'Lunas',
    defaulted: 'Bermasalah',
    yearLabel: 'Tahun',
    units: 'Unit',

    // Auth & Login
    portalBadge: 'Portal Koperasi Karyawan',
    brandSubtitle: 'Potongan Gaji & Buku Pinjaman',
    loginHeroDesc:
      'Administrasi koperasi terpusat berbasis Google Sheets. Kelola data anggota, potongan gaji, simpanan, jadwal multi-pinjaman, dan laporan yang dapat diaudit tanpa pencatatan Excel manual.',
    gsPrimaryTitle: 'Database Utama Google Sheets',
    gsPrimaryDesc: 'Tab terstruktur dengan kredensial hanya di sisi server',
    privateRoleTitle: 'Privat & Berbasis Peran',
    privateRoleDesc: 'Data anggota dan saldo hanya dapat diakses setelah login',
    authorizedSignIn: 'Masuk Terotorisasi',
    welcomeBack: 'Selamat datang kembali',
    loginSubtitle: 'Masuk menggunakan akun Admin atau Staf/Clerk koperasi Anda.',
    username: 'Nama Pengguna',
    usernamePlaceholder: 'Masukkan nama pengguna',
    password: 'Kata Sandi',
    passwordPlaceholder: 'Masukkan kata sandi',
    signingIn: 'Sedang masuk...',
    signInBtn: 'Masuk ke Dashboard',
    quickDemoTitle: 'Kredensial Demo Lokal',
    roleAdmin: 'Admin',
    roleClerk: 'Staf / Clerk',
    toastLoggedOut: 'Berhasil keluar dari sesi.',
    toastWelcome: 'Selamat datang',
    toastSignedInAs: 'Masuk sebagai',
    toastLoginFailed: 'Login gagal',

    // Navigation & Shell
    navDashboard: 'Dashboard',
    navMembers: 'Data Anggota',
    navTransactions: 'Simpanan & Potongan',
    navLoans: 'Data Pinjaman',
    navReports: 'Laporan & Ekspor',
    navImport: 'Migrasi Excel',
    navSettings: 'Pengaturan & Audit',
    coopFinance: 'Keuangan Koperasi',
    gsLive: 'Google Sheets Aktif',
    localWorkbook: 'Workbook Spreadsheet',
    dbConnectedSub: 'Terkoneksi • Lapisan DB Tunggal',
    dbCheckingSub: 'Memeriksa koneksi...',
    signOutTitle: 'Keluar',

    // Dashboard
    dashTitle: 'Ringkasan Koperasi',
    dashSubtitlePrefix: 'Ringkasan potongan gaji, simpanan, dan portofolio pinjaman untuk',
    kpiTotalDeductions: 'Total Potongan Bulan Ini',
    kpiDeductionEntries: 'entri potongan',
    kpiLedgerLink: 'Buku Besar',
    kpiSavings: 'Simpanan Pokok & Wajib',
    kpiPrincipal: 'Pokok',
    kpiMandatory: 'Wajib',
    kpiLoanInstallments: 'Angsuran Pinjaman Dipotong',
    kpiPctOfTotal: '% dari total potongan gaji',
    kpiNoInstallments: 'Belum ada angsuran pada periode ini',
    kpiOutstandingBalance: 'Total Sisa Saldo Pinjaman',
    kpiLoansFlagged: 'pinjaman ditandai perlu review',
    kpiAllReconciled: 'Semua saldo pinjaman aktif terekonsiliasi',
    kpiActiveMembers: 'Anggota Aktif',
    kpiAcrossDepts: 'Di seluruh unit / payroll',
    kpiInDept: 'Di unit',
    kpiManageLink: 'Kelola →',
    kpiActiveLoans: 'Pinjaman Aktif / Hampir Lunas',
    kpiNearingCount: 'hampir lunas',
    kpiTrackedById: 'Dilacak terpisah berdasarkan Loan ID',
    kpiViewLoansLink: 'Lihat Pinjaman →',
    emptyPeriodTitle: 'Belum ada data potongan gaji untuk',
    emptyPeriodDesc:
      'Ubah filter bulan, tahun, unit, atau status di atas, catat transaksi simpanan/angsuran baru, atau impor workbook Excel potongan gaji.',
    resetNov2026: 'Reset ke November 2026',
    recordTransactionsBtn: 'Catat Transaksi',
    chartTrendTitle: 'Tren Potongan Bulanan',
    chartTrendDesc: 'Simpanan vs. angsuran pinjaman lintas periode gaji',
    chartDeptTitle: 'Perbandingan per Unit / Payroll',
    chartDeptDesc: 'Perbandingan potongan antar unit payroll',
    seriesLoanInstallments: 'Angsuran Pinjaman',
    seriesMandatorySavings: 'Simpanan Wajib',
    seriesPrincipalSavings: 'Simpanan Pokok',
    attentionTitle: 'Angsuran & Saldo yang Perlu Perhatian',
    attentionDesc:
      'Aturan pinjaman belum ditentukan, selisih saldo, peringatan validasi, dan pinjaman hampir lunas',
    openLoansLink: 'Buka Data Pinjaman →',
    noAttentionMsg: 'Tidak ada saldo bermasalah atau peringatan angsuran pada filter yang dipilih.',
    preservedBalance: 'Saldo tersimpan',
    catMismatch: 'Selisih',
    catNeedsReview: 'Perlu Review',
    catValidation: 'Validasi',
    catNearingEnd: 'Hampir Lunas',

    // Members
    membersTitle: 'Data Anggota',
    membersDesc:
      'Anggota koperasi unik yang terhubung dengan Member ID stabil. Multi-pinjaman disimpan terpisah.',
    addMemberBtn: 'Tambah Anggota',
    searchMembersPlaceholder: 'Cari Member ID, nama, unit payroll, atau catatan...',
    emptyMembersTitle: 'Tidak ada anggota sesuai filter',
    emptyMembersDesc: 'Coba hapus kata kunci pencarian atau tambahkan anggota koperasi baru.',
    colMemberId: 'Member ID',
    colName: 'Nama',
    colPayrollDept: 'Unit / Payroll',
    colJoinDate: 'Tgl Bergabung',
    colTotalSavings: 'Total Simpanan',
    colActiveLoans: 'Pinjaman Aktif',
    noLoans: 'Tidak ada pinjaman',
    activeCountSuffix: 'aktif',
    editMemberTitle: 'Edit Anggota',
    addMemberTitle: 'Tambah Anggota Koperasi Baru',
    memberModalDesc:
      'Anggota menggunakan Member ID unik — jangan gunakan akhiran nama seperti (1) atau (2) untuk membedakan pinjaman.',
    memberIdOptLabel: 'Member ID (opsional — otomatis dibuat jika kosong)',
    fullNameLabel: 'Nama Lengkap *',
    fullNamePlaceholder: 'Nama lengkap karyawan',
    payrollDeptLabel: 'Unit / Payroll *',
    joinDateLabel: 'Tanggal Bergabung',
    memberNotesPlaceholder: 'Catatan opsional anggota',
    saveChangesBtn: 'Simpan Perubahan',
    createMemberBtn: 'Buat Anggota',
    deactivateMember: 'Nonaktifkan anggota',
    reactivateMember: 'Aktifkan kembali anggota',

    // Transactions & Payroll
    txnsTitle: 'Simpanan & Potongan Gaji',
    txnsDesc:
      'Catat simpanan pokok, simpanan wajib, dan angsuran pinjaman dengan kontrol draf → ditinjau → final.',
    recordDeductionBtn: 'Catat Potongan',
    periodNetTotal: 'Total Bersih Periode',
    periodFinalizedDesc:
      'Periode sudah final dan terkunci. Edit langsung dinonaktifkan — Admin dapat mencatat Koreksi berjejak atau membuka kembali periode.',
    periodReviewedDesc:
      'Sudah ditinjau dan siap difinalisasi oleh Admin. Entri masih dapat disesuaikan sebelum dikunci.',
    periodDraftDesc:
      'Periode gaji masih draf. Catat entri atau impor Excel, lalu lanjutkan ke status Ditinjau.',
    markReviewedBtn: 'Tandai Ditinjau',
    cancelReviewBtn: 'Batalkan Review (Ke Draf)',
    finalizeLockBtn: 'Finalisasi & Kunci',
    reopenDraftBtn: 'Buka Kembali ke Draf',
    searchTxnsPlaceholder: 'Cari Txn ID, anggota, Loan ID, catatan...',
    emptyTxnsTitle: 'Tidak ada transaksi ditemukan',
    emptyTxnsDesc: 'Belum ada data simpanan atau angsuran pinjaman untuk periode dan filter ini.',
    colTxnId: 'Txn ID',
    colPeriodDate: 'Periode / Tgl',
    colTypeLoan: 'Jenis & Pinjaman',
    correctBtn: 'Koreksi',
    correctionOf: 'Koreksi dari',
    reasonPrefix: 'Alasan:',
    voidTitle: 'Batalkan (void) transaksi draf/ditinjau',
    addTxnTitle: 'Catat Simpanan atau Potongan Gaji',
    addTxnDesc:
      'Nominal default simpanan pokok & wajib dapat diatur di Pengaturan (bukan aturan tetap dari Excel contoh).',
    payrollPeriodLabel: 'Periode Gaji *',
    txnDateLabel: 'Tanggal Transaksi *',
    txnTypeLabel: 'Jenis Transaksi *',
    linkLoanLabel: 'Hubungkan ke Pinjaman *',
    instNoLabel: 'Angsuran Ke',
    amountIdrLabel: 'Nominal (IDR) *',
    txnNotesPlaceholder: 'Catatan potongan gaji opsional',
    saveTxnBtn: 'Simpan Transaksi',
    recordingBtn: 'Mencatat...',
    reopenTitle: 'Buka Kembali Periode ke Draf',
    reopenDesc:
      'Membuka kembali periode mengizinkan edit dan pencatatan potongan normal. Aksi dan alasannya akan tercatat di Activity Log untuk audit.',
    reopenReasonLabel: 'Alasan Audit Pembukaan Kembali *',
    reopenReasonPlaceholder: 'Mis. Terlanjur klik finalisasi sebelum verifikasi payroll selesai...',
    confirmReopenBtn: 'Konfirmasi Buka ke Draf',
    reopeningBtn: 'Membuka...',
    correctModalTitle: 'Koreksi Berjejak —',
    correctModalDesc:
      'Transaksi final asli tetap utuh. Entri penyesuaian akan ditambahkan dan tercatat di log audit.',
    originalEntryLabel: 'Entri Asli:',
    originalAmountLabel: 'Nominal Asli:',
    correctedAmountLabel: 'Nominal Akhir yang Benar (IDR) *',
    adjustmentDeltaLabel: 'Selisih penyesuaian tercatat:',
    correctionReasonLabel: 'Alasan Audit Koreksi *',
    correctionReasonPlaceholder: 'Jelaskan mengapa entri gaji final ini perlu disesuaikan...',
    recordCorrectionBtn: 'Simpan Koreksi Berjejak',

    // Loans
    loansTitle: 'Data Pinjaman',
    loansDesc:
      'Pinjaman disimpan terpisah dari data anggota dengan Loan ID unik. Aturan pelunasan yang belum ditentukan ditandai perlu review, bukan ditebak.',
    newLoanBtn: 'Pinjaman Baru',
    searchLoansPlaceholder: 'Cari Loan ID, nama anggota, catatan...',
    emptyLoansTitle: 'Tidak ada data pinjaman',
    emptyLoansDesc: 'Ubah filter pencarian atau buat data pinjaman baru terhubung ke Member ID.',
    colLoanId: 'Loan ID',
    colPrincipal: 'Pokok / Plafon',
    colProgress: 'Progres',
    colOutstanding: 'Sisa Saldo',
    colStatus: 'Status',
    historyBtn: 'Riwayat',
    loanPrincipalLabel: 'Pokok / Total Pinjaman',
    preservedBalLabel: 'Saldo Tersimpan',
    ruleExpectedLabel: 'Hitungan Aturan',
    notAssumed: 'Tidak diasumsikan',
    reconHeader: 'Rekonsiliasi:',
    ruleLabel: 'Aturan:',
    recordedPaymentsTitle: 'Riwayat Pembayaran Angsuran Tercatat',
    noPaymentsMsg: 'Belum ada transaksi angsuran yang tercatat untuk pinjaman ini.',
    editLoanTitle: 'Edit Pinjaman',
    createLoanTitle: 'Buat Data Pinjaman Terpisah',
    loanModalDesc:
      'Saldo tidak pernah dihitung dengan asumsi jika metode bunga, biaya, atau pelunasan belum ditentukan.',
    loanDateLabel: 'Tanggal Pinjam *',
    loanAmountLabel: 'Jumlah Pinjaman (IDR) *',
    termMonthsLabel: 'Tenor (Bulan) *',
    instPerPeriodLabel: 'Angsuran / Periode *',
    currentInstLabel: 'Angsuran Ke',
    repaymentRuleLabel: 'Aturan Perhitungan Pinjaman',
    ruleUnspecified: 'Belum Ditentukan (Pertahankan Sumber & Tandai Review)',
    rulePrincipalOnly: 'Pokok Saja (Bunga 0%, Biaya Rp 0)',
    ruleFlatInterest: 'Bunga Flat (Ikuti Tarif & Biaya di Pengaturan)',
    outstandingBalLabel: 'Sisa Saldo Pinjaman (IDR)',
    outstandingBalPlaceholder: 'Nilai saldo dari sumber',
    updateLoanBtn: 'Perbarui Pinjaman',
    createLoanBtn: 'Buat Pinjaman',

    // Reports
    reportsTitle: 'Laporan & Ekspor',
    reportsDesc:
      'Setiap angka dapat ditelusuri ke transaksi sumbernya. Ekspor ke CSV, Excel (.xlsx), atau cetak laporan.',
    exportCsvBtn: 'Ekspor CSV',
    exportExcelBtn: 'Ekspor Excel (.xlsx)',
    printReportBtn: 'Cetak Laporan',
    repTabMonthly: 'Ringkasan Potongan Bulanan',
    repTabMember: 'Rincian per Anggota',
    repTabSavings: 'Ringkasan Simpanan',
    repTabActiveLoans: 'Pinjaman Aktif & Sisa Saldo',
    repTabLoanHistory: 'Riwayat Angsuran Pinjaman',
    repTabDept: 'Ringkasan per Unit / Payroll',
    generatedLabel: 'Dibuat pada:',
    tracedPrefix: 'Tertaut ke',
    tracedSuffix: 'transaksi sumber',
    emptyReportTitle: 'Tidak ada data laporan untuk filter ini',
    emptyReportDesc: 'Coba pilih periode, unit, anggota, atau jenis transaksi lain.',
    grandTotal: 'TOTAL KESELURUHAN',

    // Import
    importTitle: 'Migrasi Data Excel',
    importDesc:
      'Impor file potongan gaji Excel dengan aman. Hanya sheet dan baris terpilih yang disimpan, data mentah tetap terjaga, dan anomali ditandai sebelum simpan.',
    step1Title: '1. Pilih File & Sheet',
    step2Title: '2. Pratinjau & Pemetaan',
    step3Title: '3. Validasi & Konfirmasi',
    step4Title: '4. Audit Tersimpan',
    chooseExcelPrompt: 'Pilih file Excel (.xlsx, .xls) atau CSV',
    readingWorkbook: 'Membaca workbook...',
    exampleWorkbookHint: 'Contoh: DATA POTONGAN KOPERASI - GAJI NOVEMBER 2026.xlsx',
    sheetsFound: 'sheet ditemukan',
    selectOnlySheetLabel: 'Pilih HANYA sheet yang akan diimpor *',
    unselectedSheetsHint: 'Sheet yang tidak dipilih tidak akan pernah diimpor.',
    targetPeriodLabel: 'Target Periode Gaji *',
    continueMappingBtn: 'Lanjut ke Pemetaan Kolom',
    mapColumnsTitle: 'Pemetaan Kolom untuk',
    mapColumnsDesc:
      'Pemetaan otomatis dapat disesuaikan. Teks & angka sel divalidasi ketat dan tidak dianggap instruksi.',
    dataRowsBadge: 'baris data',
    notMapped: '— Tidak dipetakan —',
    rawPreviewTitle: 'Pratinjau Data Mentah',
    validateInspectBtn: 'Validasi & Periksa Anomali',
    validatingBtn: 'Memvalidasi...',
    selectedRowsLabel: 'Baris Terpilih',
    blockingErrorsLabel: 'Error Penghalang',
    warningsFlagsLabel: 'Peringatan / Flag',
    recordsToWriteLabel: 'Data Akan Ditulis',
    rowValidationTitle: 'Validasi per Baris & Pemilihan Selektif',
    rowValidationDesc:
      'Hilangkan centang pada baris error yang ingin dilewati. Baris tidak terpilih tidak akan disimpan.',
    fixDeselectAlert: 'Perbaiki atau batal pilih baris error sebelum melanjutkan',
    confirmImportTitle: 'Konfirmasi Sebelum Menyimpan ke Spreadsheet Database',
    confirmImportCheckbox:
      'Saya sudah memeriksa pratinjau, pemetaan kolom, dan peringatan yang ditandai, dan menyetujui penyimpanan impor ini.',
    editMappingBtn: 'Ubah Pemetaan',
    confirmSaveImportBtn: 'Konfirmasi & Simpan Impor',
    savingImportBtn: 'Menyimpan Impor...',
    importSavedTitle: 'Migrasi Excel Berhasil Disimpan',
    startAnotherImportBtn: 'Mulai Impor Lain',
    importHistoryTitle: 'Riwayat Audit Impor',
    importHistoryDesc: 'Batch migrasi Excel yang tersimpan beserta ringkasan validasinya',
    noImportsYet: 'Belum ada workbook Excel yang diimpor.',

    // Settings
    settingsTitle: 'Pengaturan, Keamanan & Log Audit',
    settingsDesc:
      'Atur default simpanan, aturan perhitungan pinjaman, koneksi Google Sheets, hak akses pengguna, dan jejak audit lengkap.',
    tabPolicy: 'Aturan Simpanan & Pinjaman',
    tabDatabase: 'Database Spreadsheet',
    tabUsers: 'Pengguna & Peran',
    tabAudit: 'Log Aktivitas',
    coopDisplayName: 'Nama Koperasi',
    nearingThresholdLabel: 'Batas Hampir Lunas (Sisa Angsuran)',
    configPrincipalLabel: 'Nominal Default Simpanan Pokok (IDR)',
    configPrincipalHint:
      'Digunakan sebagai isian awal saat mencatat simpanan pokok; dapat diubah Admin kapan saja.',
    configMandatoryLabel: 'Nominal Default Simpanan Wajib (IDR)',
    loanRuleSectionTitle: 'Aturan Rekonsiliasi Saldo Pinjaman (Tanpa Asumsi)',
    defaultCalcRuleLabel: 'Aturan Perhitungan Default',
    flatRateLabel: 'Bunga Flat Tahunan (%)',
    flatFeeLabel: 'Biaya Admin Flat (IDR)',
    deptsListLabel: 'Daftar Unit / Payroll (satu per baris)',
    saveSettingsBtn: 'Simpan Pengaturan Koperasi',
    dbLayerTitle: 'Lapisan Koneksi Database Spreadsheet Tunggal',
    verifiedTabsTitle: 'Tab Spreadsheet Terverifikasi',
    credsSecurityNote:
      'Kredensial Google dikelola penuh di sisi server melalui .env dan tidak pernah dikirim ke browser.',
    openLiveSheetBtn: 'Buka Google Sheets Live',
    verifySchemaBtn: 'Verifikasi / Inisialisasi Tab & Header',
    downloadBackupBtn: 'Unduh Backup Workbook (.xlsx)',
    accountsTitle: 'Akun Pengguna Koperasi',
    accountsDesc: 'Kelola hak akses Admin dan Staf / Clerk',
    addAccountTitle: 'Tambah Akun Pengguna',
    addAccountDesc: 'Buat login baru untuk Admin atau Staf / Clerk',
    roleLabel: 'Peran *',
    roleClerkDesc: 'Staf / Clerk (Catat transaksi & lihat laporan)',
    roleAdminDesc: 'Admin (Pengguna, pengaturan, impor & koreksi)',
    passwordMinLabel: 'Kata Sandi (min 6 karakter) *',
    createAccountBtn: 'Buat Akun',
    deactivateBtn: 'Nonaktifkan',
    activateBtn: 'Aktifkan',
    auditLogTitle: 'Log Aktivitas & Audit',
    auditLogDesc: 'Catatan permanen login, perubahan pengaturan, impor, dan koreksi',
    colTimestamp: 'Waktu',
    colUser: 'Pengguna',
    colAction: 'Aksi',
    colEntity: 'Entitas / ID',
    colSummary: 'Ringkasan Perubahan',
  },
  en: {
    // Common
    all: 'All',
    allMonths: 'All Months',
    allYears: 'All Years',
    allPeriods: 'All Periods',
    allDepartments: 'All Departments',
    allStatuses: 'All Statuses',
    allTypes: 'All Types',
    allMembers: 'All Members',
    allReconciliation: 'All Reconciliation',
    filters: 'Filters',
    actions: 'Actions',
    cancel: 'Cancel',
    save: 'Save',
    saving: 'Saving...',
    notes: 'Notes',
    status: 'Status',
    period: 'Period',
    date: 'Date',
    amount: 'Amount',
    member: 'Member',
    department: 'Department / Payroll',
    createdDate: 'Created Date',
    lastUpdated: 'Last Updated',
    back: 'Back',
    confirm: 'Confirm',
    active: 'Active',
    inactive: 'Inactive',
    draft: 'Draft',
    reviewed: 'Reviewed',
    finalized: 'Finalized',
    voided: 'Voided',
    reconciled: 'Reconciled',
    needsReview: 'Needs Review',
    mismatch: 'Mismatch',
    nearingEnd: 'Near End',
    paidOff: 'Paid Off',
    defaulted: 'Defaulted',
    yearLabel: 'Year',
    units: 'Units',

    // Auth & Login
    portalBadge: 'Employee Cooperative Portal',
    brandSubtitle: 'Payroll Deductions & Loan Ledger',
    loginHeroDesc:
      'Centralized cooperative administration backed by Google Sheets. Manage member records, payroll deductions, savings, multi-loan schedules, and auditable reports without manual Excel bookkeeping.',
    gsPrimaryTitle: 'Google Sheets Primary Database',
    gsPrimaryDesc: 'Structured tabs with server-side credentials only',
    privateRoleTitle: 'Private & Role-Protected',
    privateRoleDesc: 'Member records and balances require authenticated access',
    authorizedSignIn: 'Authorized Sign In',
    welcomeBack: 'Welcome back',
    loginSubtitle: 'Sign in with your cooperative Admin or Clerk account.',
    username: 'Username',
    usernamePlaceholder: 'Enter username',
    password: 'Password',
    passwordPlaceholder: 'Enter password',
    signingIn: 'Signing in...',
    signInBtn: 'Sign In to Dashboard',
    quickDemoTitle: 'Quick Local Demo Credentials',
    roleAdmin: 'Admin',
    roleClerk: 'Clerk',
    toastLoggedOut: 'Signed out successfully.',
    toastWelcome: 'Welcome back',
    toastSignedInAs: 'Signed in as',
    toastLoginFailed: 'Sign in failed',

    // Navigation & Shell
    navDashboard: 'Dashboard',
    navMembers: 'Members',
    navTransactions: 'Savings & Payroll',
    navLoans: 'Loan Records',
    navReports: 'Reports & Export',
    navImport: 'Excel Migration',
    navSettings: 'Settings & Audit',
    coopFinance: 'Cooperative Finance',
    gsLive: 'Google Sheets Live',
    localWorkbook: 'Spreadsheet Workbook',
    dbConnectedSub: 'Connected • Single DB Layer',
    dbCheckingSub: 'Checking connection...',
    signOutTitle: 'Sign out',

    // Dashboard
    dashTitle: 'Cooperative Overview',
    dashSubtitlePrefix: 'Payroll deduction metrics, savings ledger, and loan portfolio for',
    kpiTotalDeductions: 'Total Monthly Deductions',
    kpiDeductionEntries: 'deduction entries',
    kpiLedgerLink: 'Ledger',
    kpiSavings: 'Principal & Mandatory Savings',
    kpiPrincipal: 'Principal',
    kpiMandatory: 'Mandatory',
    kpiLoanInstallments: 'Loan Installments Deducted',
    kpiPctOfTotal: '% of total payroll deductions',
    kpiNoInstallments: 'No installments in selected period',
    kpiOutstandingBalance: 'Total Outstanding Loan Balance',
    kpiLoansFlagged: 'loan(s) flagged for review',
    kpiAllReconciled: 'All active loan balances reconciled',
    kpiActiveMembers: 'Active Members',
    kpiAcrossDepts: 'Across all payroll departments',
    kpiInDept: 'In',
    kpiManageLink: 'Manage →',
    kpiActiveLoans: 'Active / Nearing Completion Loans',
    kpiNearingCount: 'nearing completion',
    kpiTrackedById: 'Tracked independently by Loan ID',
    kpiViewLoansLink: 'View Loans →',
    emptyPeriodTitle: 'No payroll deduction records for',
    emptyPeriodDesc:
      'Adjust the month, year, department, or status filters above, record new savings/installments, or import a payroll Excel workbook.',
    resetNov2026: 'Reset to November 2026',
    recordTransactionsBtn: 'Record Transactions',
    chartTrendTitle: 'Monthly Deduction Trend',
    chartTrendDesc: 'Savings vs. loan installments across payroll periods',
    chartDeptTitle: 'Deductions by Department',
    chartDeptDesc: 'Comparison across payroll units',
    seriesLoanInstallments: 'Loan Installments',
    seriesMandatorySavings: 'Mandatory Savings',
    seriesPrincipalSavings: 'Principal Savings',
    attentionTitle: 'Installments & Balances Needing Attention',
    attentionDesc:
      'Unreconciled loan rules, balance discrepancies, validation alerts, and loans nearing completion',
    openLoansLink: 'Open Loan Records →',
    noAttentionMsg: 'No flagged balances or installment alerts for the selected filters.',
    preservedBalance: 'Preserved balance',
    catMismatch: 'Mismatch',
    catNeedsReview: 'Needs Review',
    catValidation: 'Validation',
    catNearingEnd: 'Nearing End',

    // Members
    membersTitle: 'Member Records',
    membersDesc:
      'Unique cooperative members linked by stable Member IDs. Multiple loans are stored separately.',
    addMemberBtn: 'Add Member',
    searchMembersPlaceholder: 'Search by Member ID, name, department, or notes...',
    emptyMembersTitle: 'No members match your filters',
    emptyMembersDesc: 'Try clearing the search query or add a new cooperative member.',
    colMemberId: 'Member ID',
    colName: 'Name',
    colPayrollDept: 'Payroll / Dept',
    colJoinDate: 'Join Date',
    colTotalSavings: 'Total Savings',
    colActiveLoans: 'Active Loans',
    noLoans: 'No loans',
    activeCountSuffix: 'active',
    editMemberTitle: 'Edit Member',
    addMemberTitle: 'Add New Cooperative Member',
    memberModalDesc:
      'Members are keyed by unique Member ID — never use name suffixes like (1) or (2).',
    memberIdOptLabel: 'Member ID (optional — auto-generated if blank)',
    fullNameLabel: 'Full Name *',
    fullNamePlaceholder: 'Employee full name',
    payrollDeptLabel: 'Payroll / Department *',
    joinDateLabel: 'Join Date',
    memberNotesPlaceholder: 'Optional member remarks',
    saveChangesBtn: 'Save Changes',
    createMemberBtn: 'Create Member',
    deactivateMember: 'Deactivate member',
    reactivateMember: 'Reactivate member',

    // Transactions & Payroll
    txnsTitle: 'Savings & Payroll Deductions',
    txnsDesc:
      'Record principal savings, mandatory savings, and loan installments with draft → reviewed → finalized controls.',
    recordDeductionBtn: 'Record Deduction',
    periodNetTotal: 'Period Net Total',
    periodFinalizedDesc:
      'Period is finalized and locked. Direct edits are disabled — Admins must record a traceable Correction entry or reopen the period.',
    periodReviewedDesc:
      'Reviewed and ready for Admin finalization. Normal entries can still be adjusted prior to locking.',
    periodDraftDesc:
      'Draft payroll period. Record entries or import Excel deductions, then advance to Reviewed.',
    markReviewedBtn: 'Mark as Reviewed',
    cancelReviewBtn: 'Cancel Review (Back to Draft)',
    finalizeLockBtn: 'Finalize & Lock Period',
    reopenDraftBtn: 'Reopen to Draft',
    searchTxnsPlaceholder: 'Search Txn ID, member, loan ID, notes...',
    emptyTxnsTitle: 'No transactions found',
    emptyTxnsDesc: 'No savings or loan installment records match the active period and filter selection.',
    colTxnId: 'Txn ID',
    colPeriodDate: 'Period / Date',
    colTypeLoan: 'Type & Loan',
    correctBtn: 'Correct',
    correctionOf: 'Correction of',
    reasonPrefix: 'Reason:',
    voidTitle: 'Void draft/reviewed transaction',
    addTxnTitle: 'Record Savings or Payroll Deduction',
    addTxnDesc:
      'Default principal & mandatory savings amounts are configurable in Settings (never hardcoded policy).',
    payrollPeriodLabel: 'Payroll Period *',
    txnDateLabel: 'Transaction Date *',
    txnTypeLabel: 'Transaction Type *',
    linkLoanLabel: 'Link to Loan *',
    instNoLabel: 'Installment Number',
    amountIdrLabel: 'Amount (IDR) *',
    txnNotesPlaceholder: 'Optional payroll deduction note',
    saveTxnBtn: 'Save Transaction',
    recordingBtn: 'Recording...',
    reopenTitle: 'Reopen Period to Draft',
    reopenDesc:
      'Reopening unlocks normal editing and deduction entry for this period. The reopen action and reason will be recorded in the Activity Log for audit traceability.',
    reopenReasonLabel: 'Audit Reason for Reopening *',
    reopenReasonPlaceholder: 'e.g. Accidental finalization before completing payroll verification...',
    confirmReopenBtn: 'Confirm Reopen to Draft',
    reopeningBtn: 'Reopening...',
    correctModalTitle: 'Traceable Correction —',
    correctModalDesc:
      'The original finalized transaction remains immutable. An adjustment entry will be appended and logged.',
    originalEntryLabel: 'Original Entry:',
    originalAmountLabel: 'Original Amount:',
    correctedAmountLabel: 'Corrected Final Amount (IDR) *',
    adjustmentDeltaLabel: 'Traceable adjustment delta:',
    correctionReasonLabel: 'Audit Reason for Correction *',
    correctionReasonPlaceholder: 'Explain why this finalized payroll entry is being adjusted...',
    recordCorrectionBtn: 'Record Traceable Correction',

    // Loans
    loansTitle: 'Loan Records',
    loansDesc:
      'Loans are stored separately from members with unique Loan IDs. Unspecified repayment rules are flagged for review instead of guessed.',
    newLoanBtn: 'New Loan Record',
    searchLoansPlaceholder: 'Search Loan ID, member name, notes...',
    emptyLoansTitle: 'No loan records found',
    emptyLoansDesc: 'Adjust your filters or create a new loan record linked to an existing Member ID.',
    colLoanId: 'Loan ID',
    colPrincipal: 'Principal',
    colProgress: 'Progress',
    colOutstanding: 'Outstanding',
    colStatus: 'Status',
    historyBtn: 'History',
    loanPrincipalLabel: 'Loan Principal',
    preservedBalLabel: 'Preserved Balance',
    ruleExpectedLabel: 'Rule Expected',
    notAssumed: 'Not assumed',
    reconHeader: 'Reconciliation:',
    ruleLabel: 'Rule:',
    recordedPaymentsTitle: 'Recorded Installment Payments',
    noPaymentsMsg: 'No installment transactions have been recorded for this loan yet.',
    editLoanTitle: 'Edit Loan',
    createLoanTitle: 'Create Separate Loan Record',
    loanModalDesc:
      'Balances are never calculated using assumptions if the repayment rule is unspecified.',
    loanDateLabel: 'Loan Date *',
    loanAmountLabel: 'Loan Principal (IDR) *',
    termMonthsLabel: 'Term (Months) *',
    instPerPeriodLabel: 'Installment / Period *',
    currentInstLabel: 'Current Inst #',
    repaymentRuleLabel: 'Repayment Calculation Rule',
    ruleUnspecified: 'Unspecified (Preserve Source & Flag for Review)',
    rulePrincipalOnly: 'Principal Only (0% Interest, Rp 0 Fee)',
    ruleFlatInterest: 'Flat Interest (Use Settings Rate & Fee)',
    outstandingBalLabel: 'Outstanding Balance (IDR)',
    outstandingBalPlaceholder: 'Preserved source value',
    updateLoanBtn: 'Update Loan',
    createLoanBtn: 'Create Loan',

    // Reports
    reportsTitle: 'Reports & Exports',
    reportsDesc:
      'Every figure traces back to source transactions. Export filtered CSV, Excel (.xlsx), or printable summaries.',
    exportCsvBtn: 'Export CSV',
    exportExcelBtn: 'Export Excel (.xlsx)',
    printReportBtn: 'Print Report',
    repTabMonthly: 'Monthly Deduction Summary',
    repTabMember: 'Deduction Details by Member',
    repTabSavings: 'Savings Summary',
    repTabActiveLoans: 'Active Loans & Balances',
    repTabLoanHistory: 'Installment History by Loan',
    repTabDept: 'Summary by Department',
    generatedLabel: 'Generated:',
    tracedPrefix: 'Traced to',
    tracedSuffix: 'source transaction(s)',
    emptyReportTitle: 'No report data for selected filters',
    emptyReportDesc: 'Try selecting a different period, department, member, or transaction type.',
    grandTotal: 'GRAND TOTAL',

    // Import
    importTitle: 'Excel Data Migration',
    importDesc:
      'Import payroll deduction workbooks safely. Only selected sheets and rows are imported, raw source values are preserved, and every discrepancy is flagged before saving.',
    step1Title: '1. Select File & Sheet',
    step2Title: '2. Preview & Column Map',
    step3Title: '3. Validate & Confirm',
    step4Title: '4. Audit Saved',
    chooseExcelPrompt: 'Choose Excel (.xlsx, .xls) or CSV file',
    readingWorkbook: 'Reading workbook...',
    exampleWorkbookHint: 'Example: November 2026 Cooperative Payroll Deductions.xlsx',
    sheetsFound: 'sheet(s) found',
    selectOnlySheetLabel: 'Select ONLY the sheet to import *',
    unselectedSheetsHint: 'Unselected sheets in this workbook will never be imported.',
    targetPeriodLabel: 'Target Payroll Period *',
    continueMappingBtn: 'Continue to Column Mapping',
    mapColumnsTitle: 'Map Columns for',
    mapColumnsDesc:
      'Auto-suggested mappings can be adjusted. Raw cell text and numbers are validated strictly — never treated as instructions.',
    dataRowsBadge: 'data rows',
    notMapped: '— Not mapped —',
    rawPreviewTitle: 'Raw Sheet Preview',
    validateInspectBtn: 'Validate & Inspect Issues',
    validatingBtn: 'Validating...',
    selectedRowsLabel: 'Selected Rows',
    blockingErrorsLabel: 'Blocking Errors',
    warningsFlagsLabel: 'Warnings / Flags',
    recordsToWriteLabel: 'Records to Write',
    rowValidationTitle: 'Row-by-Row Validation & Selective Row Control',
    rowValidationDesc:
      'Uncheck any error row you want to skip. Unselected rows are never saved.',
    fixDeselectAlert: 'Fix or deselect error row(s) to proceed',
    confirmImportTitle: 'Confirm Before Saving to Spreadsheet Database',
    confirmImportCheckbox:
      'I have reviewed the preview, column mapping, and flagged issues and confirm saving this import.',
    editMappingBtn: 'Edit Mapping',
    confirmSaveImportBtn: 'Confirm & Save Import',
    savingImportBtn: 'Saving Import...',
    importSavedTitle: 'Excel Migration Saved',
    startAnotherImportBtn: 'Start Another Import',
    importHistoryTitle: 'Import Audit History',
    importHistoryDesc: 'Preserved Excel migration batches and validation summaries',
    noImportsYet: 'No Excel workbooks have been imported yet.',

    // Settings
    settingsTitle: 'Settings, Security & Audit Log',
    settingsDesc:
      'Configure savings defaults, loan calculation rules, Google Sheets database connectivity, role permissions, and full audit trail.',
    tabPolicy: 'Savings & Loan Rules',
    tabDatabase: 'Spreadsheet Database',
    tabUsers: 'Users & Roles',
    tabAudit: 'Activity Log',
    coopDisplayName: 'Cooperative Display Name',
    nearingThresholdLabel: 'Nearing Completion Threshold (Remaining Installments)',
    configPrincipalLabel: 'Configurable Principal Savings Amount (IDR)',
    configPrincipalHint:
      'Used as default pre-fill when recording principal savings; never hardcoded from sample Excel files.',
    configMandatoryLabel: 'Configurable Mandatory Savings Amount (IDR)',
    loanRuleSectionTitle: 'Loan Balance Reconciliation Rule (No-Assumptions Policy)',
    defaultCalcRuleLabel: 'Default Calculation Rule',
    flatRateLabel: 'Annual Flat Interest Rate (%)',
    flatFeeLabel: 'Flat Admin Fee (IDR)',
    deptsListLabel: 'Payroll Departments / Units (one per line)',
    saveSettingsBtn: 'Save Cooperative Settings',
    dbLayerTitle: 'Single Spreadsheet Database Connection Layer',
    verifiedTabsTitle: 'Verified Spreadsheet Tabs',
    credsSecurityNote:
      'Google credentials are managed strictly on the backend server via .env and never exposed to the browser.',
    openLiveSheetBtn: 'Open Live Google Sheet',
    verifySchemaBtn: 'Verify / Initialize Tabs & Headers',
    downloadBackupBtn: 'Download Workbook Backup (.xlsx)',
    accountsTitle: 'Cooperative Accounts',
    accountsDesc: 'Manage Admin and Clerk access rights',
    addAccountTitle: 'Add User Account',
    addAccountDesc: 'Create a new Admin or Clerk login',
    roleLabel: 'Role *',
    roleClerkDesc: 'Clerk (Record transactions & view reports)',
    roleAdminDesc: 'Admin (Users, settings, imports & corrections)',
    passwordMinLabel: 'Password (min 6 chars) *',
    createAccountBtn: 'Create Account',
    deactivateBtn: 'Deactivate',
    activateBtn: 'Activate',
    auditLogTitle: 'Activity & Audit Log',
    auditLogDesc: 'Immutable log of authentication, settings, imports, and corrections',
    colTimestamp: 'Timestamp',
    colUser: 'User',
    colAction: 'Action',
    colEntity: 'Entity / ID',
    colSummary: 'Change Summary',
  },
} as const;

export type TranslationKey = keyof typeof TRANSLATIONS.id;

interface I18nContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (key: TranslationKey) => string;
  statusLabel: (status: string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'en' || saved === 'id') return saved;
    } catch {
      // ignore
    }
    return 'id'; // Default: Bahasa Indonesia
  });

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // ignore
    }
  }, [lang]);

  function setLang(next: Language) {
    setLangState(next);
  }

  function t(key: TranslationKey): string {
    return TRANSLATIONS[lang][key];
  }

  function statusLabel(status: string): string {
    switch (status) {
      case 'active':
        return t('active');
      case 'inactive':
        return t('inactive');
      case 'draft':
        return t('draft');
      case 'reviewed':
        return t('reviewed');
      case 'finalized':
        return t('finalized');
      case 'voided':
        return t('voided');
      case 'reconciled':
        return t('reconciled');
      case 'needs_review':
        return t('needsReview');
      case 'mismatch':
        return t('mismatch');
      case 'nearing_completion':
        return t('nearingEnd');
      case 'paid_off':
        return t('paidOff');
      case 'defaulted':
        return t('defaulted');
      default:
        return status;
    }
  }

  return (
    <I18nContext.Provider value={{ lang, setLang, t, statusLabel }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within LanguageProvider');
  return ctx;
}

export function LanguageSwitcher({
  tone = 'dark',
  className = '',
}: {
  tone?: 'dark' | 'light';
  className?: string;
}) {
  const { lang, setLang } = useI18n();
  const isDark = tone === 'dark';

  return (
    <div
      role="group"
      aria-label="Language switcher"
      className={cn(
        'inline-flex items-center gap-1 rounded-xl p-1 border text-xs font-bold',
        isDark
          ? 'bg-white/8 border-white/15 text-white/75'
          : 'bg-muted border-border text-muted-foreground',
        className
      )}
    >
      <Globe className={cn('w-3.5 h-3.5 ml-1.5 mr-0.5', isDark ? 'text-[#A9C29D]' : 'text-muted-foreground')} />
      <button
        type="button"
        onClick={() => setLang('id')}
        className={cn(
          'px-2.5 py-1 rounded-lg transition cursor-pointer',
          lang === 'id'
            ? 'bg-[#4DCA05] text-[#05110F] shadow-2xs'
            : isDark
            ? 'hover:text-white'
            : 'hover:text-foreground'
        )}
      >
        ID
      </button>
      <button
        type="button"
        onClick={() => setLang('en')}
        className={cn(
          'px-2.5 py-1 rounded-lg transition cursor-pointer',
          lang === 'en'
            ? 'bg-[#4DCA05] text-[#05110F] shadow-2xs'
            : isDark
            ? 'hover:text-white'
            : 'hover:text-foreground'
        )}
      >
        EN
      </button>
    </div>
  );
}
