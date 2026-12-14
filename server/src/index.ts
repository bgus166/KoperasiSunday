import 'dotenv/config';
import { createApp } from './app.js';
import { createSpreadsheetDatabase } from './db/spreadsheetDatabase.js';

async function main() {
  const db = createSpreadsheetDatabase();
  await db.initialize({ seedDemoData: db.mode === 'local_xlsx' });

  const app = createApp(db);
  const port = Number(process.env.PORT || 3001);

  app.listen(port, () => {
    console.log(
      `[KoperasiSunday API] Listening on http://localhost:${port} (database mode: ${db.mode})`
    );
  });
}

main().catch((err) => {
  console.error('[KoperasiSunday API] Fatal startup error:', err);
  process.exit(1);
});
