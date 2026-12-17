import React from 'react';
import {
  Document,
  type DocumentProps,
  Page,
  StyleSheet,
  Text,
  View,
  renderToBuffer,
} from '@react-pdf/renderer';
import { NextResponse } from 'next/server';
import { verifyAdminActionPermission } from '@/lib/auth/admin';
import { getAdminApplications, getAdminPayrollData } from '@/features/admin/queries';
import { formatPeriode, formatRupiah } from '@/lib/formatters';
import { PDF_PALETTE } from '@/styles/pdfPalette';

const styles = StyleSheet.create({
  page: {
    padding: 28,
    fontSize: 9,
    fontFamily: 'Helvetica',
    color: PDF_PALETTE.ink,
  },
  header: {
    marginBottom: 16,
    borderBottomWidth: 1.5,
    borderBottomColor: PDF_PALETTE.ink,
    paddingBottom: 8,
  },
  title: {
    fontSize: 15,
    fontWeight: 'bold',
  },
  subtitle: {
    fontSize: 9,
    color: PDF_PALETTE.muted,
    marginTop: 3,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: PDF_PALETTE.ink,
    color: PDF_PALETTE.white,
    paddingVertical: 6,
    paddingHorizontal: 6,
    fontWeight: 'bold',
  },
  row: {
    flexDirection: 'row',
    borderBottomWidth: 0.5,
    borderBottomColor: PDF_PALETTE.border,
    paddingVertical: 5,
    paddingHorizontal: 6,
  },
  totalRow: {
    flexDirection: 'row',
    backgroundColor: PDF_PALETTE.tint,
    paddingVertical: 6,
    paddingHorizontal: 6,
    fontWeight: 'bold',
    marginTop: 4,
  },
  right: { textAlign: 'right' },
  colCode: { width: '14%' },
  colName: { width: '24%' },
  colDept: { width: '16%' },
  colMoney: { width: '15%', textAlign: 'right' },
  colWide: { width: '28%' },
});

export async function GET(request: Request) {
  const perm = await verifyAdminActionPermission('reports.export');
  if (!perm.ok) {
    return NextResponse.json({ error: perm.message }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const type = searchParams.get('type') ?? 'payroll';
  const periodParam = searchParams.get('period') ?? undefined;

  let docElement: React.ReactElement<DocumentProps>;
  let filename = 'laporan_koperasi.pdf';

  if (type === 'transfers') {
    const apps = (await getAdminApplications()).filter((a) => a.status === 'approved');
    const total = apps.reduce((s, a) => s + Number(a.requested_amount), 0);

    docElement = (
      <Document>
        <Page size="A4" style={styles.page}>
          <View style={styles.header}>
            <Text style={styles.title}>Koperasi Sunday — Daftar Pengajuan Siap Transfer</Text>
            <Text style={styles.subtitle}>
              Dicetak pada {new Date().toLocaleDateString('id-ID')} · Total {apps.length} pengajuan
            </Text>
          </View>

          <View style={styles.tableHeader}>
            <Text style={styles.colCode}>Kode</Text>
            <Text style={styles.colName}>Anggota</Text>
            <Text style={styles.colWide}>Rekening Tujuan</Text>
            <Text style={styles.colMoney}>Tenor</Text>
            <Text style={styles.colMoney}>Nominal</Text>
          </View>

          {apps.map((a) => (
            <View key={a.id} style={styles.row}>
              <Text style={styles.colCode}>{a.application_code}</Text>
              <Text style={styles.colName}>
                {a.member_name} ({a.department_name})
              </Text>
              <Text style={styles.colWide}>
                {a.bank_name_snapshot} · {a.account_number_snapshot} ({a.account_holder_snapshot})
              </Text>
              <Text style={styles.colMoney}>{a.tenor_months} Bln</Text>
              <Text style={styles.colMoney}>{formatRupiah(a.requested_amount)}</Text>
            </View>
          ))}

          <View style={styles.totalRow}>
            <Text style={{ width: '85%' }}>TOTAL DANA SIAP TRANSFER</Text>
            <Text style={styles.colMoney}>{formatRupiah(total)}</Text>
          </View>
        </Page>
      </Document>
    );
    filename = `daftar_siap_transfer_${new Date().toISOString().slice(0, 10)}.pdf`;
  } else {
    const payroll = await getAdminPayrollData(periodParam);
    const totalSavings = payroll.lines.reduce(
      (s, l) => s + l.principal_savings + l.mandatory_savings,
      0
    );
    const totalLoans = payroll.lines.reduce((s, l) => s + l.loan_installments, 0);
    const grandTotal = totalSavings + totalLoans;

    docElement = (
      <Document>
        <Page size="A4" style={styles.page}>
          <View style={styles.header}>
            <Text style={styles.title}>
              Koperasi Sunday — Rekap Potongan Gaji ({formatPeriode(payroll.activeKey)})
            </Text>
            <Text style={styles.subtitle}>
              Status Periode: {payroll.activePeriod?.status === 'finalized' ? 'FINAL' : 'DRAFT'} ·{' '}
              {payroll.lines.length} anggota
            </Text>
          </View>

          <View style={styles.tableHeader}>
            <Text style={styles.colCode}>ID</Text>
            <Text style={styles.colName}>Nama Anggota</Text>
            <Text style={styles.colDept}>Departemen</Text>
            <Text style={styles.colMoney}>Simpanan</Text>
            <Text style={styles.colMoney}>Cicilan</Text>
            <Text style={styles.colMoney}>Total</Text>
          </View>

          {payroll.lines.map((line) => (
            <View key={line.member_id} style={styles.row}>
              <Text style={styles.colCode}>{line.member_code}</Text>
              <Text style={styles.colName}>{line.member_name}</Text>
              <Text style={styles.colDept}>{line.department_name}</Text>
              <Text style={styles.colMoney}>
                {formatRupiah(line.principal_savings + line.mandatory_savings)}
              </Text>
              <Text style={styles.colMoney}>{formatRupiah(line.loan_installments)}</Text>
              <Text style={styles.colMoney}>{formatRupiah(line.total_deduction)}</Text>
            </View>
          ))}

          <View style={styles.totalRow}>
            <Text style={{ width: '54%' }}>TOTAL POTONGAN GAJI</Text>
            <Text style={styles.colMoney}>{formatRupiah(totalSavings)}</Text>
            <Text style={styles.colMoney}>{formatRupiah(totalLoans)}</Text>
            <Text style={styles.colMoney}>{formatRupiah(grandTotal)}</Text>
          </View>
        </Page>
      </Document>
    );
    filename = `rekap_potongan_gaji_${payroll.activeKey}.pdf`;
  }

  const pdfBuffer = await renderToBuffer(docElement);
  return new NextResponse(Buffer.from(pdfBuffer), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  });
}
