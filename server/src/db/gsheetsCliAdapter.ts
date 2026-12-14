import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import * as XLSX from 'xlsx';
import type { DatabaseStatus } from '../../../shared/types.js';
import { ALL_SHEET_NAMES, SHEET_SCHEMAS, type SheetName } from './schema.js';
import { AsyncMutex, type RawSheetRow, type SpreadsheetAdapter } from './adapter.js';

const execFileAsync = promisify(execFile);

interface CacheEntry {
  rows: RawSheetRow[];
  fetchedAt: number;
}

/**
 * Live Google Sheets adapter powered by the authenticated `gsheets` CLI.
 * Allows seamless live read/write synchronization with a Google Spreadsheet
 * without exposing any credentials to the frontend.
 */
export class GSheetsCliAdapter implements SpreadsheetAdapter {
  readonly mode = 'google_sheets' as const;
  private readonly spreadsheetId: string;
  private readonly mutex = new AsyncMutex();
  private readonly cache = new Map<SheetName, CacheEntry>();
  private readonly inflight = new Map<SheetName, Promise<RawSheetRow[]>>();
  private readonly rowCountHint = new Map<SheetName, number>();
  private readonly cacheTtlMs = 60_000;

  constructor(spreadsheetId: string) {
    this.spreadsheetId = spreadsheetId;
  }

  private async runCli(args: string[], retries = 2): Promise<string> {
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const { stdout } = await execFileAsync('gsheets', args, {
          maxBuffer: 20 * 1024 * 1024,
          timeout: 30_000,
        });
        return stdout;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const isRateLimit = msg.includes('429') || msg.includes('RATE_LIMIT_EXCEEDED');
        if (isRateLimit && attempt < retries) {
          await new Promise((r) => setTimeout(r, (attempt + 1) * 1500));
          continue;
        }
        throw err;
      }
    }
    throw new Error('gsheets CLI command failed after retries');
  }

  private async listSheets(): Promise<Array<{ id: number; title: string }>> {
    const out = await this.runCli(['readonly', 'list-sheets', this.spreadsheetId, '--json']);
    return JSON.parse(out) as Array<{ id: number; title: string }>;
  }

  private async runBatchOps(
    ops: Array<{ op: 'write' | 'append'; range: string; data: string[][] }>
  ): Promise<void> {
    const tmpFile = path.join(
      os.tmpdir(),
      `koperasi-gsheets-${Date.now()}-${Math.floor(Math.random() * 100000)}.json`
    );
    fs.writeFileSync(tmpFile, JSON.stringify(ops), 'utf8');
    try {
      await this.runCli(['mutate', 'batch', this.spreadsheetId, '-f', tmpFile]);
    } finally {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    }
  }

  async ensureSchema(): Promise<void> {
    await this.mutex.runExclusive(async () => {
      const sheets = await this.listSheets();
      const existingTitles = new Set(sheets.map((s) => s.title));

      for (const tab of ALL_SHEET_NAMES) {
        if (!existingTitles.has(tab)) {
          await this.runCli(['mutate', 'add-sheet', this.spreadsheetId, '--title', tab]);
        }
      }

      // Check and ensure header row on each tab
      const headerOps: Array<{ op: 'write'; range: string; data: string[][] }> = [];
      for (const tab of ALL_SHEET_NAMES) {
        const expected = [...SHEET_SCHEMAS[tab]];
        let currentHeader: string[] = [];
        try {
          const out = await this.runCli([
            'readonly',
            'read',
            this.spreadsheetId,
            `${tab}!1:1`,
            '--json',
          ]);
          const parsed = JSON.parse(out) as string[][];
          currentHeader = (parsed[0] ?? []).map((v) => String(v).trim());
        } catch {
          currentHeader = [];
        }
        const matches =
          currentHeader.length === expected.length &&
          expected.every((h, idx) => currentHeader[idx] === h);
        if (!matches) {
          headerOps.push({ op: 'write', range: `${tab}!A1`, data: [expected] });
        }
      }

      if (headerOps.length > 0) {
        await this.runBatchOps(headerOps);
      }
      this.cache.clear();
    });
  }

  async getStatus(): Promise<DatabaseStatus> {
    try {
      const sheets = await this.listSheets();
      const tabsPresent = sheets.map((s) => s.title);
      const missingTabs = ALL_SHEET_NAMES.filter((t) => !tabsPresent.includes(t));
      return {
        mode: 'google_sheets',
        connected: true,
        spreadsheet_id: this.spreadsheetId,
        local_path: null,
        tabs_present: tabsPresent,
        missing_tabs: missingTabs,
        message:
          missingTabs.length === 0
            ? 'Connected live to Google Sheets — all 8 cooperative database tabs verified.'
            : `Connected to Google Sheets. Missing tabs: ${missingTabs.join(', ')}.`,
      };
    } catch (err) {
      return {
        mode: 'google_sheets',
        connected: false,
        spreadsheet_id: this.spreadsheetId,
        local_path: null,
        tabs_present: [],
        missing_tabs: [...ALL_SHEET_NAMES],
        message: `Google Sheets connection error: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  async readSheet(sheetName: SheetName): Promise<RawSheetRow[]> {
    const cached = this.cache.get(sheetName);
    if (cached && Date.now() - cached.fetchedAt < this.cacheTtlMs) {
      return cached.rows.map((r) => ({ ...r }));
    }

    const existingPromise = this.inflight.get(sheetName);
    if (existingPromise) {
      const res = await existingPromise;
      return res.map((r) => ({ ...r }));
    }

    const fetchPromise = (async () => {
      const headers = SHEET_SCHEMAS[sheetName];
      const out = await this.runCli([
        'readonly',
        'read',
        this.spreadsheetId,
        `${sheetName}!A1:Z5000`,
        '--json',
      ]);
      const values = (JSON.parse(out) as string[][]) || [];
      this.rowCountHint.set(sheetName, values.length);
      if (values.length <= 1) {
        this.cache.set(sheetName, { rows: [], fetchedAt: Date.now() });
        return [];
      }

      const sheetHeaders = values[0].map((v) => String(v).trim());
      const rows: RawSheetRow[] = [];
      for (let i = 1; i < values.length; i++) {
        const rawRow = values[i];
        if (!rawRow || rawRow.every((cell) => String(cell ?? '').trim() === '')) continue;
        const obj: RawSheetRow = {};
        for (const h of headers) {
          const idx = sheetHeaders.indexOf(h);
          obj[h] = idx >= 0 && rawRow[idx] !== undefined ? String(rawRow[idx]) : '';
        }
        rows.push(obj);
      }
      this.cache.set(sheetName, { rows, fetchedAt: Date.now() });
      return rows;
    })();

    this.inflight.set(sheetName, fetchPromise);
    try {
      const res = await fetchPromise;
      return res.map((r) => ({ ...r }));
    } finally {
      this.inflight.delete(sheetName);
    }
  }

  async writeSheet(sheetName: SheetName, rows: RawSheetRow[]): Promise<void> {
    await this.mutex.runExclusive(async () => {
      const headers = [...SHEET_SCHEMAS[sheetName]];
      const matrix: string[][] = [
        headers,
        ...rows.map((row) =>
          headers.map((h) => (row[h] !== undefined && row[h] !== null ? String(row[h]) : ''))
        ),
      ];

      // Pad with blank rows if previous sheet had more rows, avoiding destructive clear commands
      const prevCount = this.rowCountHint.get(sheetName) ?? matrix.length;
      if (prevCount > matrix.length) {
        const emptyRow = headers.map(() => '');
        for (let i = matrix.length; i < prevCount; i++) {
          matrix.push([...emptyRow]);
        }
      }

      await this.runBatchOps([{ op: 'write', range: `${sheetName}!A1`, data: matrix }]);
      this.rowCountHint.set(sheetName, rows.length + 1);
      this.cache.set(sheetName, {
        rows: rows.map((r) => ({ ...r })),
        fetchedAt: Date.now(),
      });
    });
  }

  async appendRows(sheetName: SheetName, rows: RawSheetRow[]): Promise<void> {
    if (rows.length === 0) return;
    await this.mutex.runExclusive(async () => {
      const headers = [...SHEET_SCHEMAS[sheetName]];
      const matrix: string[][] = rows.map((row) =>
        headers.map((h) => (row[h] !== undefined && row[h] !== null ? String(row[h]) : ''))
      );

      await this.runBatchOps([{ op: 'append', range: `${sheetName}!A1`, data: matrix }]);
      this.cache.delete(sheetName);
    });
  }

  async exportWorkbookBuffer(): Promise<Buffer> {
    const wb = XLSX.utils.book_new();
    for (const tab of ALL_SHEET_NAMES) {
      const headers = [...SHEET_SCHEMAS[tab]];
      const rows = await this.readSheet(tab);
      const aoa = [headers, ...rows.map((r) => headers.map((h) => r[h] ?? ''))];
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      XLSX.utils.book_append_sheet(wb, ws, tab);
    }
    return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  }
}
