import { Router } from 'express';
import multer from 'multer';
import type { ImportColumnMapping } from '../../../shared/types.js';
import { requireRole, type AuthenticatedRequest } from '../auth/middleware.js';
import type { SpreadsheetDatabase } from '../db/spreadsheetDatabase.js';
import {
  commitImportValidation,
  inspectExcelBuffer,
  validateImportSheet,
} from '../services/excelImportService.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

// Keep uploaded file buffers in short-lived server memory by uploadId for the multi-step wizard
const uploadCache = new Map<string, { buffer: Buffer; filename: string; uploadedAt: number }>();

function pruneUploadCache() {
  const cutoff = Date.now() - 30 * 60 * 1000;
  for (const [k, v] of uploadCache.entries()) {
    if (v.uploadedAt < cutoff) uploadCache.delete(k);
  }
}

export function createImportRouter(db: SpreadsheetDatabase): Router {
  const router = Router();

  router.get('/history', async (_req, res) => {
    const batches = await db.getImportBatches();
    res.json({
      batches: batches.map(({ raw_payload_json: _raw, ...rest }) => rest),
    });
  });

  router.get('/history/:batchId/raw', requireRole('admin'), async (req, res) => {
    const batches = await db.getImportBatches();
    const batch = batches.find((b) => b.batch_id === req.params.batchId);
    if (!batch) {
      res.status(404).json({ error: `Import batch ${req.params.batchId} not found.` });
      return;
    }
    res.json({
      batch_id: batch.batch_id,
      filename: batch.filename,
      sheet_name: batch.sheet_name,
      mapping: JSON.parse(batch.column_mapping_json || '{}'),
      raw_rows: JSON.parse(batch.raw_payload_json || '[]'),
    });
  });

  // Step 1: Upload workbook & inspect available sheets
  router.post('/inspect', requireRole('admin'), upload.single('file'), (req, res) => {
    pruneUploadCache();
    if (!req.file) {
      res.status(400).json({ error: 'Please select an Excel (.xlsx, .xls) or CSV file.' });
      return;
    }
    try {
      const inspected = inspectExcelBuffer(req.file.buffer, req.file.originalname);
      const uploadId = `UPL-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
      uploadCache.set(uploadId, {
        buffer: req.file.buffer,
        filename: req.file.originalname,
        uploadedAt: Date.now(),
      });
      res.json({ upload_id: uploadId, ...inspected });
    } catch (err) {
      res.status(400).json({
        error: `Failed to parse spreadsheet: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  });

  // Step 2-5: Preview, column mapping, validation, and error/warning summary
  router.post('/validate', requireRole('admin'), async (req, res) => {
    const { upload_id, sheet_name, period, mapping, excluded_row_indices } = req.body as {
      upload_id?: string;
      sheet_name?: string;
      period?: string;
      mapping?: ImportColumnMapping;
      excluded_row_indices?: number[];
    };

    if (!upload_id || !uploadCache.has(upload_id)) {
      res.status(400).json({ error: 'Upload session expired or invalid. Please re-select the Excel file.' });
      return;
    }
    if (!sheet_name) {
      res.status(400).json({ error: 'Please select a sheet to import.' });
      return;
    }
    if (!period || !/^\d{4}-\d{2}$/.test(period)) {
      res.status(400).json({ error: 'Please specify a valid payroll period (YYYY-MM).' });
      return;
    }

    const cached = uploadCache.get(upload_id)!;
    try {
      const result = await validateImportSheet(db, cached.buffer, {
        filename: cached.filename,
        sheet_name,
        period,
        mapping: mapping || {},
        excluded_row_indices: excluded_row_indices || [],
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  // Step 6: User confirms and commits import
  router.post('/commit', requireRole('admin'), async (req: AuthenticatedRequest, res) => {
    const { upload_id, sheet_name, period, mapping, excluded_row_indices, confirmed } = req.body as {
      upload_id?: string;
      sheet_name?: string;
      period?: string;
      mapping?: ImportColumnMapping;
      excluded_row_indices?: number[];
      confirmed?: boolean;
    };

    if (!confirmed) {
      res.status(400).json({ error: 'Explicit user confirmation is required before saving import data.' });
      return;
    }
    if (!upload_id || !uploadCache.has(upload_id)) {
      res.status(400).json({ error: 'Upload session expired or invalid. Please re-select the file.' });
      return;
    }
    if (!sheet_name || !period || !/^\d{4}-\d{2}$/.test(period)) {
      res.status(400).json({ error: 'Valid sheet_name and period (YYYY-MM) are required.' });
      return;
    }

    const cached = uploadCache.get(upload_id)!;
    try {
      const validation = await validateImportSheet(db, cached.buffer, {
        filename: cached.filename,
        sheet_name,
        period,
        mapping: mapping || {},
        excluded_row_indices: excluded_row_indices || [],
      });

      const outcome = await commitImportValidation(db, validation, mapping || {}, {
        username: req.user!.username,
        role: req.user!.role,
      });

      uploadCache.delete(upload_id);
      res.status(201).json({ ...outcome, validation_summary: {
        selected_rows: validation.selected_rows,
        warning_rows: validation.warning_rows,
      }});
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  return router;
}
