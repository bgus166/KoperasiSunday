import fs from 'node:fs';
import path from 'node:path';
import * as XLSX from 'xlsx';
import type { DatabaseStatus } from '../../../shared/types.js';
import { ALL_SHEET_NAMES, SHEET_SCHEMAS, type SheetName } from './schema.js';
import { AsyncMutex, type RawSheetRow, type SpreadsheetAdapter } from './adapter.js';

export class LocalXlsxAdapter implements SpreadsheetAdapter {
  readonly mode = 'local_xlsx' as const;
  private readonly filePath: string;
  private readonly mutex = new AsyncMutex();

  constructor(filePath: string) {
    this.filePath = path.resolve(filePath);
  }

  private loadWorkbook(): XLSX.WorkBook {
    if (fs.existsSync(this.filePath)) {
      return XLSX.readFile(this.filePath, { raw: false });
    }
    return XLSX.utils.book_new();
  }

  private saveWorkbook(wb: XLSX.WorkBook): void {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmpPath = `${this.filePath}.tmp`;
    XLSX.writeFile(wb, tmpPath, { bookType: 'xlsx' });
    fs.renameSync(tmpPath, this.filePath);
  }

  async ensureSchema(): Promise<void> {
    await this.mutex.runExclusive(async () => {
      const wb = this.loadWorkbook();
      let dirty = !fs.existsSync(this.filePath);

      for (const tab of ALL_SHEET_NAMES) {
        const headers = [...SHEET_SCHEMAS[tab]];
        if (!wb.SheetNames.includes(tab)) {
          const ws = XLSX.utils.aoa_to_sheet([headers]);
          XLSX.utils.book_append_sheet(wb, ws, tab);
          dirty = true;
        } else {
          const ws = wb.Sheets[tab];
          const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
          const currentHeader = (aoa[0] ?? []).map((v) => String(v).trim());
          const matches =
            currentHeader.length === headers.length &&
            headers.every((h, idx) => currentHeader[idx] === h);
          if (!matches) {
            // Preserve existing rows mapped by header name
            const existingRows = this.parseWorksheet(ws, tab);
            const rebuilt = [
              headers,
              ...existingRows.map((r) => headers.map((h) => r[h] ?? '')),
            ];
            wb.Sheets[tab] = XLSX.utils.aoa_to_sheet(rebuilt);
            dirty = true;
          }
        }
      }

      if (dirty) {
        this.saveWorkbook(wb);
      }
    });
  }

  private parseWorksheet(ws: XLSX.WorkSheet | undefined, sheetName: SheetName): RawSheetRow[] {
    if (!ws) return [];
    const headers = SHEET_SCHEMAS[sheetName];
    const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
    if (aoa.length <= 1) return [];

    const sheetHeaders = (aoa[0] ?? []).map((v) => String(v).trim());
    const rows: RawSheetRow[] = [];
    for (let i = 1; i < aoa.length; i++) {
      const rawRow = aoa[i];
      if (!rawRow || rawRow.every((cell) => String(cell ?? '').trim() === '')) continue;
      const obj: RawSheetRow = {};
      for (const h of headers) {
        const idx = sheetHeaders.indexOf(h);
        obj[h] = idx >= 0 && rawRow[idx] !== undefined && rawRow[idx] !== null ? String(rawRow[idx]) : '';
      }
      rows.push(obj);
    }
    return rows;
  }

  async getStatus(): Promise<DatabaseStatus> {
    try {
      const wb = this.loadWorkbook();
      const tabsPresent = wb.SheetNames;
      const missingTabs = ALL_SHEET_NAMES.filter((t) => !tabsPresent.includes(t));
      return {
        mode: 'local_xlsx',
        connected: fs.existsSync(this.filePath),
        spreadsheet_id: null,
        local_path: this.filePath,
        tabs_present: tabsPresent,
        missing_tabs: missingTabs,
        message:
          'Running with local multi-tab spreadsheet workbook (.xlsx). Configure GOOGLE_SPREADSHEET_ID and Service Account credentials in server .env to switch to live Google Sheets.',
      };
    } catch (err) {
      return {
        mode: 'local_xlsx',
        connected: false,
        spreadsheet_id: null,
        local_path: this.filePath,
        tabs_present: [],
        missing_tabs: [...ALL_SHEET_NAMES],
        message: `Local workbook error: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  async readSheet(sheetName: SheetName): Promise<RawSheetRow[]> {
    const wb = this.loadWorkbook();
    return this.parseWorksheet(wb.Sheets[sheetName], sheetName);
  }

  async writeSheet(sheetName: SheetName, rows: RawSheetRow[]): Promise<void> {
    await this.mutex.runExclusive(async () => {
      const wb = this.loadWorkbook();
      const headers = [...SHEET_SCHEMAS[sheetName]];
      const aoa = [
        headers,
        ...rows.map((r) => headers.map((h) => (r[h] !== undefined && r[h] !== null ? String(r[h]) : ''))),
      ];
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      if (wb.SheetNames.includes(sheetName)) {
        wb.Sheets[sheetName] = ws;
      } else {
        XLSX.utils.book_append_sheet(wb, ws, sheetName);
      }
      this.saveWorkbook(wb);
    });
  }

  async appendRows(sheetName: SheetName, rows: RawSheetRow[]): Promise<void> {
    if (rows.length === 0) return;
    await this.mutex.runExclusive(async () => {
      const wb = this.loadWorkbook();
      const existing = this.parseWorksheet(wb.Sheets[sheetName], sheetName);
      const merged = [...existing, ...rows];
      const headers = [...SHEET_SCHEMAS[sheetName]];
      const aoa = [
        headers,
        ...merged.map((r) => headers.map((h) => (r[h] !== undefined && r[h] !== null ? String(r[h]) : ''))),
      ];
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      if (wb.SheetNames.includes(sheetName)) {
        wb.Sheets[sheetName] = ws;
      } else {
        XLSX.utils.book_append_sheet(wb, ws, sheetName);
      }
      this.saveWorkbook(wb);
    });
  }

  async exportWorkbookBuffer(): Promise<Buffer> {
    const wb = this.loadWorkbook();
    return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  }
}
