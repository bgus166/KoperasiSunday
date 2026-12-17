import crypto from 'node:crypto';
import ExcelJS from 'exceljs';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAdminActivity, verifyAdminActionPermission } from '@/lib/auth/admin';

function generateTempPassword(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(8);
  let out = '';
  for (let i = 0; i < 8; i++) out += chars[bytes[i] % chars.length];
  return out;
}

function slugFirstName(fullName: string): string {
  const first = fullName.trim().split(/\s+/)[0] ?? 'anggota';
  return first.toLowerCase().replace(/[^a-z0-9]/g, '') || 'anggota';
}

function normalizeHeader(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function parseCellDate(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  const str = String(value ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  return new Date().toISOString().slice(0, 10);
}

export async function POST(request: Request) {
  const perm = await verifyAdminActionPermission('members.manage');
  if (!perm.ok) {
    return NextResponse.json({ error: perm.message }, { status: 403 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'File Excel (.xlsx) wajib diunggah.' }, { status: 400 });
    }

    const buffer = await file.arrayBuffer();
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);

    const sheet = workbook.worksheets[0];
    if (!sheet || sheet.rowCount < 2) {
      return NextResponse.json(
        { error: 'Sheet Excel kosong atau tidak memiliki baris data.' },
        { status: 400 }
      );
    }

    const headerRow = sheet.getRow(1);
    const colIdx: Record<string, number> = {};
    headerRow.eachCell((cell, colNumber) => {
      const h = normalizeHeader(cell.value);
      if (h.includes('nama') || h === 'name') colIdx.name = colNumber;
      if (h.includes('departemen') || h.includes('department') || h.includes('payroll'))
        colIdx.department = colNumber;
      if (h.includes('tanggal') || h.includes('join') || h.includes('date'))
        colIdx.joinDate = colNumber;
      if (h.includes('wa') || h.includes('whatsapp') || h.includes('hp')) colIdx.wa = colNumber;
      if (h.includes('simpanan') || h.includes('pokok') || h.includes('saldo'))
        colIdx.savings = colNumber;
    });

    if (!colIdx.name) {
      return NextResponse.json(
        {
          error:
            'Kolom "Nama" tidak ditemukan di baris header pertama. Pastikan ada kolom Nama dan Departemen.',
        },
        { status: 400 }
      );
    }

    const adminClient = createAdminClient();
    const [{ data: existingMembers }, { data: existingDepts }] = await Promise.all([
      adminClient.from('members').select('member_code, username, full_name'),
      adminClient.from('departments').select('id, name'),
    ]);

    let maxSeq = 0;
    const existingUsernames = new Set<string>();
    const existingNames = new Set<string>();
    for (const m of existingMembers ?? []) {
      existingUsernames.add(m.username.toLowerCase());
      existingNames.add(m.full_name.trim().toLowerCase());
      const match = m.member_code.match(/(\d+)$/);
      if (match) {
        const n = Number.parseInt(match[1], 10);
        if (n > maxSeq) maxSeq = n;
      }
    }

    const deptMap = new Map<string, string>();
    for (const d of existingDepts ?? []) {
      deptMap.set(d.name.trim().toLowerCase(), d.id);
    }

    const imported: Array<{ memberCode: string; fullName: string; username: string; tempPassword: string }> = [];
    const skipped: Array<{ row: number; reason: string }> = [];

    for (let r = 2; r <= sheet.rowCount; r++) {
      const row = sheet.getRow(r);
      const rawName = String(row.getCell(colIdx.name).value ?? '').trim();
      if (!rawName) continue;

      if (existingNames.has(rawName.toLowerCase())) {
        skipped.push({ row: r, reason: `${rawName} sudah terdaftar.` });
        continue;
      }

      const rawDept = colIdx.department
        ? String(row.getCell(colIdx.department).value ?? '').trim() || 'Umum'
        : 'Umum';
      let deptId = deptMap.get(rawDept.toLowerCase());
      if (!deptId) {
        const { data: newDept } = await adminClient
          .from('departments')
          .upsert({ name: rawDept, is_active: true }, { onConflict: 'name' })
          .select('id')
          .single();
        if (newDept?.id) {
          const newDeptId = String(newDept.id);
          deptId = newDeptId;
          deptMap.set(rawDept.toLowerCase(), newDeptId);
        }
      }
      if (!deptId) {
        skipped.push({ row: r, reason: `Gagal membuat departemen ${rawDept}.` });
        continue;
      }

      maxSeq += 1;
      let seqStr = String(maxSeq).padStart(3, '0');
      const slug = slugFirstName(rawName);
      let username = `${slug}${seqStr}`;
      while (existingUsernames.has(username)) {
        maxSeq += 1;
        seqStr = String(maxSeq).padStart(3, '0');
        username = `${slug}${seqStr}`;
      }
      const memberCode = `KS-${seqStr}`;
      const tempPassword = generateTempPassword();
      const joinDate = colIdx.joinDate ? parseCellDate(row.getCell(colIdx.joinDate).value) : new Date().toISOString().slice(0, 10);
      const wa = colIdx.wa ? String(row.getCell(colIdx.wa).value ?? '').trim() : '';
      const initialSavings = colIdx.savings
        ? Number.parseInt(String(row.getCell(colIdx.savings).value ?? '').replace(/\D/g, ''), 10) || 0
        : 0;

      const { data: authCreated, error: authErr } = await adminClient.auth.admin.createUser({
        email: `${username}@member.koperasisunday.local`,
        password: tempPassword,
        email_confirm: true,
      });

      if (authErr || !authCreated.user) {
        skipped.push({ row: r, reason: `Gagal buat akun auth untuk ${rawName}.` });
        continue;
      }

      const { data: insertedMember, error: mErr } = await adminClient
        .from('members')
        .insert({
          auth_user_id: authCreated.user.id,
          member_code: memberCode,
          username,
          full_name: rawName,
          department_id: deptId,
          join_date: joinDate,
          whatsapp_number: wa || null,
          status: 'active',
        })
        .select('id')
        .single();

      if (mErr || !insertedMember) {
        await adminClient.auth.admin.deleteUser(authCreated.user.id).catch(() => {});
        skipped.push({ row: r, reason: `Gagal simpan baris ${rawName}.` });
        continue;
      }

      if (initialSavings > 0) {
        const periodKey = joinDate.slice(0, 7);
        const { data: period } = await adminClient
          .from('payroll_periods')
          .upsert(
            { period_key: periodKey, status: 'finalized', finalized_at: new Date().toISOString() },
            { onConflict: 'period_key' }
          )
          .select('id')
          .single();

        if (period) {
          await adminClient.from('transactions').insert({
            period_id: period.id,
            member_id: insertedMember.id,
            transaction_type: 'principal_savings',
            amount: initialSavings,
            status: 'finalized',
            notes: `Import Excel (${file.name})`,
            created_by: perm.ctx.admin.id,
          });
        }
      }

      existingUsernames.add(username);
      existingNames.add(rawName.toLowerCase());
      imported.push({ memberCode, fullName: rawName, username, tempPassword });
    }

    await logAdminActivity(perm.ctx, {
      action: 'IMPORT_MEMBERS_EXCEL',
      entityType: 'member',
      entityId: file.name,
      summary: `Import Excel anggota: ${imported.length} berhasil, ${skipped.length} dilewati`,
    });

    return NextResponse.json({
      ok: true,
      importedCount: imported.length,
      skippedCount: skipped.length,
      imported,
      skipped,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal memproses file Excel.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
