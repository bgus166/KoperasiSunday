import type { DatabaseStatus } from '../../../shared/types.js';
import type { SheetName } from './schema.js';

export type RawSheetRow = Record<string, string>;

export interface SpreadsheetAdapter {
  readonly mode: 'google_sheets' | 'local_xlsx';
  ensureSchema(): Promise<void>;
  getStatus(): Promise<DatabaseStatus>;
  readSheet(sheetName: SheetName): Promise<RawSheetRow[]>;
  writeSheet(sheetName: SheetName, rows: RawSheetRow[]): Promise<void>;
  appendRows(sheetName: SheetName, rows: RawSheetRow[]): Promise<void>;
  exportWorkbookBuffer(): Promise<Buffer>;
}

/** Simple async FIFO mutex to serialize spreadsheet write operations safely. */
export class AsyncMutex {
  private chain: Promise<void> = Promise.resolve();

  async runExclusive<T>(fn: () => Promise<T>): Promise<T> {
    let release!: () => void;
    const prev = this.chain;
    this.chain = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }
}
