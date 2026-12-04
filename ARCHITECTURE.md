# Nexus Retail architecture

Nexus Retail is a single-process, loopback-only demonstration. Its runtime has no third-party network services.

## Request and data flow

| Layer | Responsibility |
| --- | --- |
| Browser | React shell, client route and history, forms, draft state, chart rendering, pagination, store/date filters, and export |
| HTTP service | Same-origin static files and JSON routes, session cookies, input limits, request guards, and application error mapping |
| Business logic | Input validation, permission and store checks, SQLite transactions, operation deduplication, inventory movements, returns, receipt processing, and activity records |
| SQLite | Relational constraints, indexes, balances, append-only movement history, seeded business records, and recorded operation keys |

The browser opens a demonstration role session with `POST /api/session`, reads current actor and authorized data via `GET /api/session` and `GET /api/data`, and posts business commands to `POST /api/actions`. After a successful mutation, the client refreshes the authorized snapshot. A page reload resolves the same session from an HttpOnly cookie. Language and appearance live in the browser's local storage.

## Business invariants

- A checkout validates active products, store and customer scope, positive integer quantities, available stock, and discounts before committing. It records unit prices and costs at sale time, reduces stock, and creates movement and audit rows in the same transaction.
- Tax is represented in whole basis points. The sale total is discounted subtotal plus rounded tax. Gross profit uses revenue excluding tax and snapshot COGS. Returns reduce collected total and tax proportionally. A non-restocked return keeps its original COGS.
- Purchase receiving is a one-time transition from ordered to received. Store transfers record a request first. Completion records opposite stock movements atomically.
- Request IDs identify inventory, checkout, transfer request, and return operations for retries. Purchase receipt and transfer completion check row state. SQLite transactional writes protect aggregate updates.
- Archived operational records retain foreign keys and historical references. Receipts resolve catalog and store labels from current records, while historical amounts and item quantities are stored on the transaction.
- Date filters use Asia/Baku business days and AZN currency. Report exports reuse filtered rows. XLSX text cells are inline strings, and CSV neutralizes sheet formula prefixes.

## Main source files

| File | Role |
| --- | --- |
| `src/server.mjs` | Loopback HTTP server, API and demo sessions |
| `src/schema.sql`, `src/retail-seed.mjs` | Initial schema and synthetic dataset |
| `src/retail.mjs` | Business commands, transactions, seed initialization and scoped snapshots |
| `src/App.jsx`, `src/Dashboard.jsx` | Application shell, routing and executive metrics |
| `src/Operations.jsx`, `src/Sales.jsx` | Catalog, operations, inventory and sales screens |
| `src/Reports.jsx`, `src/export.js` | Reporting transformations and downloadable files |
| `build.mjs` | Reproducible production asset bundle |

The database starts with schema version 1. Expansion beyond the current single-PC deployment would require versioned forward migrations, incremental query endpoints and a tenant-aware authorization and storage design.
