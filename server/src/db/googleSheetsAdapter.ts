import { google, sheets_v4 } from 'googleapis';
import * as XLSX from 'xlsx';
import type { DatabaseStatus } from '../../../shared/types.js';
import { ALL_SHEET_NAMES, SHEET_SCHEMAS, type SheetName } from './schema.js';
import { AsyncMutex, type RawSheetRow, type SpreadsheetAdapter } from './adapter.js';

export interface GoogleSheetsConfig {
  spreadsheetId: string;
  serviceAccountEmail: string;
  privateKey: string;
}

export class GoogleSheetsAdapter implements SpreadsheetAdapter {
  readonly mode = 'google_sheets' as const;
  private readonly config: GoogleSheetsConfig;
  private readonly sheets: sheets_v4.Sheets;
  private readonly mutex = new AsyncMutex();

  constructor(config: GoogleSheetsConfig) {
    this.config = config;
    const auth = new google.auth.JWT({
      email: config.serviceAccountEmail,
      key: config.privateKey.replace(/\\n/g, '\n'),
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
    this.sheets = google.sheets({ version: 'v4', auth });
  }

  async ensureSchema(): Promise<void> {
    await this.mutex.runExclusive(async () => {
      const meta = await this.sheets.spreadsheets.get({
        spreadsheetId: this.config.spreadsheetId,
      });

      const existingTitles = new Set(
        (meta.data.sheets ?? []).map((s) => s.properties?.title).filter(Boolean) as string[]
      );

      const requests: sheets_v4.Schema$Request[] = [];
      for (const tab of ALL_SHEET_NAMES) {
        if (!existingTitles.has(tab)) {
          requests.push({
            addSheet: {
              properties: { title: tab },
            },
          });
        }
      }

      if (requests.length > 0) {
        await this.sheets.spreadsheets.batchUpdate({
          spreadsheetId: this.config.spreadsheetId,
          requestBody: { requests },
        });
      }

      // Ensure fixed headers exist on row 1 of each tab
      for (const tab of ALL_SHEET_NAMES) {
        const headers = [...SHEET_SCHEMAS[tab]];
        const res = await this.sheets.spreadsheets.values.get({
          spreadsheetId: this.config.spreadsheetId,
          range: `${tab}!1:1`,
        });
        const currentHeader = (res.data.values?.[0] ?? []).map((v) => String(v).trim());
        const matches =
          currentHeader.length === headers.length &&
          headers.every((h, idx) => currentHeader[idx] === h);
        if (!matches) {
          await this.sheets.spreadsheets.values.update({
            spreadsheetId: this.config.spreadsheetId,
            range: `${tab}!A1`,
            valueInputOption: 'RAW',
            requestBody: { values: [headers] },
          });
        }
      }
    });
  }

  async getStatus(): Promise<DatabaseStatus> {
    try {
      const meta = await this.sheets.spreadsheets.get({
        spreadsheetId: this.config.spreadsheetId,
      });
      const tabsPresent = (meta.data.sheets ?? [])
        .map((s) => s.properties?.title)
        .filter(Boolean) as string[];
      const missingTabs = ALL_SHEET_NAMES.filter((t) => !tabsPresent.includes(t));
      return {
        mode: 'google_sheets',
        connected: true,
        spreadsheet_id: this.config.spreadsheetId,
        local_path: null,
        tabs_present: tabsPresent,
        missing_tabs: missingTabs,
        message:
          missingTabs.length === 0
            ? 'Connected to Google Sheets with all required tabs verified.'
            : `Connected to Google Sheets. Missing tabs: ${missingTabs.join(', ')}.`,
      };
    } catch (err) {
      return {
        mode: 'google_sheets',
        connected: false,
        spreadsheet_id: this.config.spreadsheetId,
        local_path: null,
        tabs_present: [],
        missing_tabs: [...ALL_SHEET_NAMES],
        message: `Google Sheets connection error: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  async readSheet(sheetName: SheetName): Promise<RawSheetRow[]> {
    const headers = SHEET_SCHEMAS[sheetName];
    const res = await this.sheets.spreadsheets.values.get({
      spreadsheetId: this.config.spreadsheetId,
      range: `${sheetName}!A:Z`,
    });
    const values = res.data.values ?? [];
    if (values.length <= 1) return [];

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
    return rows;
  }

  async writeSheet(sheetName: SheetName, rows: RawSheetRow[]): Promise<void> {
    await this.mutex.runExclusive(async () => {
      const headers = [...SHEET_SCHEMAS[sheetName]];
      const matrix: string[][] = [
        headers,
        ...rows.map((row) => headers.map((h) => (row[h] !== undefined && row[h] !== null ? String(row[h]) : ''))),
      ];

      await this.sheets.spreadsheets.values.clear({
        spreadsheetId: this.config.spreadsheetId,
        range: `${sheetName}!A:Z`,
      });

      await this.sheets.spreadsheets.values.update({
        spreadsheetId: this.config.spreadsheetId,
        range: `${sheetName}!A1`,
        valueInputOption: 'RAW',
        requestBody: { values: matrix },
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
      await this.sheets.spreadsheets.values.append({
        spreadsheetId: this.config.spreadsheetId,
        range: `${sheetName}!A1`,
        valueInputOption: 'RAW',
        insertDataOption: 'INSERT_ROWS',
        requestBody: { values: matrix },
      });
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
