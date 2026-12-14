# Koperasi Sunday — Employee Cooperative Finance Dashboard

A modern fintech web dashboard application for managing employee cooperative records, payroll deductions, savings, loans, Excel migrations, and auditable reports — backed by **Google Sheets** as its primary spreadsheet database.

## Key Features

- **Modern Fintech Dashboard**: Summary cards, interactive Month / Year / Department / Status filters, Monthly Deduction Trend chart, Department Comparison chart, Attention Needed queue, and informative empty states.
- **Member Records**: Unique stable `member_id` keys, department/payroll tracking, join dates, activation/deactivation, and separate multi-loan tracking (prevents legacy `(1)` / `(2)` name-based loan duplication).
- **Savings & Payroll Deductions**: Configurable Principal & Mandatory Savings defaults (never hardcoded from sample files), Draft → Reviewed → Finalized period workflow, and Admin-only **traceable corrections** for finalized periods.
- **Loan Records & Reconciliation**: Separate `Loans` tab, payment history per loan, term/installment validation, and a **no-assumptions balance policy** (preserves imported source balances and flags unreconcilable or mismatched balances for review rather than guessing interest/fee rules).
- **6-Step Excel Data Migration**: Select file & single sheet → Preview & column mapping → Validate required fields, dates, IDR amounts, duplicate members, legacy `(1)`/`(2)` loan suffixes, and installment consistency → Review error/warning summary → Explicitly confirm → Save with raw source data preserved in `Import_Logs`.
- **Reports & Exports**: Six filterable report views traced to source transaction IDs, with CSV export, multi-sheet Excel (`.xlsx`) export, and clean printable reports.
- **Access & Security**: Private login (zero member data or balances on public pages), `Admin` and `Clerk` roles, server-side-only Google Sheets credentials, and a complete `Activity_Log`.

## Quick Start

```bash
npm install
npm run seed:sample   # Generates samples/November_2026_Cooperative_Payroll_Deductions.xlsx
npm run dev           # Starts API (:3001) and Vite frontend (:5173)
```

Open `http://localhost:5173` and sign in with the default local accounts (manageable in **Settings & Audit → Users & Roles**):
- **Admin**: `admin` / `admin123`
- **Clerk**: `clerk` / `clerk123`

## Connecting to Google Sheets (Primary Database)

All application reads and writes route through a single server-side spreadsheet database layer (`server/src/db/spreadsheetDatabase.ts`). By default, if Google Sheets environment variables are not set, the app runs against an identical multi-tab local spreadsheet (`data/cooperative_database.xlsx`).

To connect directly to **Google Sheets**:

1. Create a Google Cloud Project and enable the **Google Sheets API**.
2. Create a **Service Account** and download its JSON key (`client_email` and `private_key`).
3. Create a blank Google Spreadsheet and **share it as Editor** with the service account email.
4. Copy `.env.example` to `.env` and fill in:
   ```env
   DATABASE_MODE=google_sheets
   GOOGLE_SPREADSHEET_ID=your_spreadsheet_id_here
   GOOGLE_SERVICE_ACCOUNT_EMAIL=your-sa@your-project.iam.gserviceaccount.com
   GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
   SESSION_SECRET=a-strong-random-secret
   ```
5. Initialize the required tabs (`Members`, `Loans`, `Transactions`, `Settings`, `Activity_Log`, `Periods`, `Import_Logs`, `Users`) and fixed headers:
   ```bash
   npm run sheets:init
   ```
   *(Or click **Verify / Initialize Tabs & Headers** inside **Settings & Audit → Spreadsheet Database**.)*

## Scripts

- `npm run dev` — Run backend API and frontend dev server concurrently
- `npm run build` — Build frontend (`dist/client`) and backend (`dist/server`)
- `npm start` — Run production server serving both API and built UI
- `npm test` — Run end-to-end Vitest suite
- `npm run seed:sample` — Generate sample `November_2026_Cooperative_Payroll_Deductions.xlsx` workbook
- `npm run sheets:init` — Create/verify all Google Sheets tabs and headers
