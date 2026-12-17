import ExcelJS from 'exceljs';
import { NextResponse } from 'next/server';
import { verifyAdminActionPermission } from '@/lib/auth/admin';
import {
  getAdminApplications,
  getAdminLoansData,
  getAdminPayrollData,
} from '@/features/admin/queries';
import { formatPeriode } from '@/lib/formatters';

function styleHeaderRow(row: ExcelJS.Row) {
  row.height = 24;
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0A0D0C' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFD0D5D2' } },
      bottom: { style: 'thin', color: { argb: 'FFD0D5D2' } },
      left: { style: 'thin', color: { argb: 'FFD0D5D2' } },
      right: { style: 'thin', color: { argb: 'FFD0D5D2' } },
    };
  });
}

export async function GET(request: Request) {
  const perm = await verifyAdminActionPermission('reports.export');
  if (!perm.ok) {
    return NextResponse.json({ error: perm.message }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const type = searchParams.get('type') ?? 'payroll';
  const periodParam = searchParams.get('period') ?? undefined;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Koperasi Sunday';
  workbook.created = new Date();

  let filename = 'koperasi_sunday_export.xlsx';

  if (type === 'transfers') {
    const apps = (await getAdminApplications()).filter((a) => a.status === 'approved');
    const sheet = workbook.addWorksheet('Siap Transfer');
    sheet.columns = [
      { header: 'Kode Pengajuan', key: 'code', width: 20 },
      { header: 'ID Anggota', key: 'memberCode', width: 14 },
      { header: 'Nama Anggota', key: 'name', width: 24 },
      { header: 'Departemen', key: 'dept', width: 18 },
      { header: 'Bank Tujuan', key: 'bank', width: 18 },
      { header: 'No. Rekening', key: 'accNo', width: 22 },
      { header: 'Nama Pemilik Rekening', key: 'accHolder', width: 24 },
      { header: 'Nominal Pencairan', key: 'amount', width: 20 },
      { header: 'Tenor (Bln)', key: 'tenor', width: 12 },
      { header: 'Cicilan / Bln', key: 'monthly', width: 18 },
    ];
    styleHeaderRow(sheet.getRow(1));

    for (const a of apps) {
      const row = sheet.addRow({
        code: a.application_code,
        memberCode: a.member_code,
        name: a.member_name,
        dept: a.department_name,
        bank: a.bank_name_snapshot,
        accNo: a.account_number_snapshot,
        accHolder: a.account_holder_snapshot,
        amount: Number(a.requested_amount),
        tenor: a.tenor_months,
        monthly: Number(a.monthly_installment),
      });
      row.getCell('amount').numFmt = '"Rp"#,##0';
      row.getCell('monthly').numFmt = '"Rp"#,##0';
    }

    const total = apps.reduce((s, a) => s + Number(a.requested_amount), 0);
    const totalRow = sheet.addRow({ name: 'TOTAL PENCAIRAN', amount: total });
    totalRow.font = { bold: true };
    totalRow.getCell('amount').numFmt = '"Rp"#,##0';

    filename = `daftar_siap_transfer_${new Date().toISOString().slice(0, 10)}.xlsx`;
  } else if (type === 'loans') {
    const { loans } = await getAdminLoansData();
    const sheet = workbook.addWorksheet('Daftar Pinjaman');
    sheet.columns = [
      { header: 'Kode Pinjaman', key: 'code', width: 20 },
      { header: 'ID Anggota', key: 'memberCode', width: 14 },
      { header: 'Nama Anggota', key: 'name', width: 24 },
      { header: 'Departemen', key: 'dept', width: 18 },
      { header: 'Tanggal Cair', key: 'date', width: 14 },
      { header: 'Pokok Pinjaman', key: 'principal', width: 18 },
      { header: 'Bunga (%)', key: 'rate', width: 12 },
      { header: 'Total Bayar', key: 'total', width: 18 },
      { header: 'Cicilan / Bln', key: 'monthly', width: 18 },
      { header: 'Tenor Terbayar', key: 'paid', width: 15 },
      { header: 'Jumlah Tenor', key: 'term', width: 14 },
      { header: 'Status', key: 'status', width: 14 },
    ];
    styleHeaderRow(sheet.getRow(1));

    for (const l of loans) {
      const row = sheet.addRow({
        code: l.loan_code,
        memberCode: l.member_code,
        name: l.member_name,
        dept: l.department_name,
        date: l.loan_date,
        principal: Number(l.principal_amount),
        rate: Number(l.interest_rate_pct),
        total: Number(l.total_repayment_amount),
        monthly: Number(l.monthly_installment),
        paid: l.paid_installments_count,
        term: l.term_months,
        status: l.status === 'paid_off' ? 'Lunas' : 'Aktif',
      });
      row.getCell('principal').numFmt = '"Rp"#,##0';
      row.getCell('total').numFmt = '"Rp"#,##0';
      row.getCell('monthly').numFmt = '"Rp"#,##0';
    }

    filename = `rekap_pinjaman_${new Date().toISOString().slice(0, 10)}.xlsx`;
  } else {
    const payroll = await getAdminPayrollData(periodParam);
    const sheet = workbook.addWorksheet(`Potongan ${payroll.activeKey}`);

    sheet.mergeCells('A1:H1');
    const titleCell = sheet.getCell('A1');
    titleCell.value = `REKAP POTONGAN GAJI KOPERASI SUNDAY — ${formatPeriode(payroll.activeKey).toUpperCase()}`;
    titleCell.font = { bold: true, size: 13 };
    sheet.getRow(1).height = 24;

    sheet.addRow([]);
    const headerRow = sheet.addRow([
      'ID Anggota',
      'Nama Anggota',
      'Departemen',
      'Simpanan Pokok',
      'Iuran Wajib',
      'Cicilan Pinjaman',
      'Total Potongan',
      'Keterangan Cicilan',
    ]);
    sheet.columns = [
      { key: 'code', width: 14 },
      { key: 'name', width: 24 },
      { key: 'dept', width: 18 },
      { key: 'principal', width: 18 },
      { key: 'mandatory', width: 16 },
      { key: 'loan', width: 18 },
      { key: 'total', width: 20 },
      { key: 'notes', width: 28 },
    ];
    styleHeaderRow(headerRow);

    let sumP = 0;
    let sumM = 0;
    let sumL = 0;
    let sumT = 0;

    for (const line of payroll.lines) {
      sumP += line.principal_savings;
      sumM += line.mandatory_savings;
      sumL += line.loan_installments;
      sumT += line.total_deduction;

      const row = sheet.addRow([
        line.member_code,
        line.member_name,
        line.department_name,
        line.principal_savings,
        line.mandatory_savings,
        line.loan_installments,
        line.total_deduction,
        line.installment_notes || '-',
      ]);
      for (const idx of [4, 5, 6, 7]) {
        row.getCell(idx).numFmt = '"Rp"#,##0';
      }
    }

    const footerRow = sheet.addRow(['', 'TOTAL KESELURUHAN', '', sumP, sumM, sumL, sumT, '']);
    footerRow.font = { bold: true };
    for (const idx of [4, 5, 6, 7]) {
      footerRow.getCell(idx).numFmt = '"Rp"#,##0';
    }

    filename = `potongan_gaji_koperasi_${payroll.activeKey}.xlsx`;
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return new NextResponse(Buffer.from(buffer), {
    status: 200,
    headers: {
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  });
}
