# Nexus Retail

Nexus Retail is a multilingual retail operations, CRM, and ERP demonstration by Tagiyev Dev. It models a fictional chain that sells fragrances, lifestyle accessories, and home goods. The demo runs on a single computer with a seeded SQLite database.

## Run on Windows

Install Node.js 24 or newer and pnpm 11. Open PowerShell in this folder and run:

```powershell
pnpm.cmd install --frozen-lockfile
pnpm.cmd build
pnpm.cmd start
```

Open [Nexus Retail](http://127.0.0.1:4173) and choose **Administrator** to see all three stores and every module. Azerbaijani is the default. The header provides **Azərbaycanca**, **Русский**, and **English** and a light/dark switch. The other demo roles are Manager and Employee, both assigned to Nexus Atelier.

The release ZIP includes a compiled bundle. If you only want to run that bundle, extract the ZIP, enter the project folder, and run `node src/server.mjs` with Node.js 24 or newer. The build steps above are for editing and rebuilding the source.

## Application features

| Area | Workflows |
| --- | --- |
| Executive dashboard | Date and store filters, previous-period comparisons, revenue trends, store breakdown, recent sales, low stock, margin, and operational indicators |
| Catalog and inventory | Products, perfume attributes and localized descriptions, categories, stock movements, low stock, valuation, two-step stock transfers, and archive controls |
| Point of sale and CRM | Product search, basket, discounts, optional tax, demo payment methods, printable receipts, partial returns, customer details and purchase history |
| Operations | Stores, employee directory, suppliers, single-product purchase orders and receiving, tasks, notifications and audit history |
| Finance and reports | Expenses, COGS, gross and operational net profit, transaction reports, sales by date/store/category, top products, inventory, customer activity, task summaries, CSV and XLSX exports |
| Workspace | Global search, role-scoped navigation, profile, settings, and local administration overview |

## Configuration and database

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4173` | HTTP port on the loopback interface |
| `NEXUS_DB` | `data/nexus.sqlite` | SQLite file path relative to the project folder, or an absolute path |

Copy `.env.example` to `.env` if overrides are needed. The server creates the database parent folder and initializes the schema the first time it opens an empty file. The seed contains three stores, six categories, 40 products, 30 customers, 12 employees, eight suppliers, 50 sales, 30 expenses, and 20 tasks. The SQLite file persists across restarts. To start from clean demonstration data while keeping prior work, set `NEXUS_DB` to a new unused filename before starting a new process.

## Development and verification

React renders the interface. The esbuild-wasm build produces hashed JavaScript and CSS bundles. Node serves the compiled shell and the JSON API. The application uses Node's built-in SQLite driver, an integer minor-unit money model, and server-side transactions. The build needs no database or privileged key.

```powershell
pnpm.cmd lint
pnpm.cmd test
pnpm.cmd build
pnpm.cmd test:e2e
```

Browser automation uses Playwright. See [TEST_REPORT.md](TEST_REPORT.md) for the installed browser and verified scenarios. The browser suite creates its own isolated database. The application has no external runtime asset or font dependency.

A single key set provides Azerbaijani, Russian, and English variants in [shell-i18n.js](src/shell-i18n.js) and [operations-i18n.js](src/operations-i18n.js). The interface retains drafts when switching languages. Business record text stays as entered. A product's language-specific descriptions are stored separately. Store dates follow Asia/Baku, and money is stored in qəpik with AZN display formatting.

## Deployment and limits

Run the demo on a trusted local computer using the instructions above. Role selection is deliberately credential-free for this portfolio demo. Public hosting requires identity provisioning, HTTPS, persistent production storage, and a separate review of the network and deployment model. Supabase discovery surfaced an unrelated project, so Nexus Retail uses local SQLite. The Supabase project was left outside the application.

Current scope includes one organization, a small seeded dataset, fixed role profiles, and operational accounting. The app uses server-authorized snapshots designed for demo volumes. Product uploads, supplier-to-catalog associations outside purchase records, multi-line purchasing, configurable business timezone and currency, invitation and account management, and automated production backup are future work. Inventory, employee and profit calculations demonstrate the workflow using fictional data. Checkout records the selected payment method without handling a payment instrument.

See [ARCHITECTURE.md](ARCHITECTURE.md), [SECURITY.md](SECURITY.md), [PORTFOLIO_CASE.md](PORTFOLIO_CASE.md), and [DEMO_AZ.md](DEMO_AZ.md).
