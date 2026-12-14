import 'dotenv/config';
import { createSpreadsheetDatabase } from '../db/spreadsheetDatabase.js';

async function main() {
  const db = createSpreadsheetDatabase();
  await db.initialize({ seedDemoData: false });
  const status = await db.getStatus();
  console.log('Spreadsheet database initialized:', JSON.stringify(status, null, 2));
}

main().catch((err) => {
  console.error('Failed to initialize spreadsheet:', err);
  process.exit(1);
});
