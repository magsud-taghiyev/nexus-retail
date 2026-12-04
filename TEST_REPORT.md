# Nexus Retail test report

Verification date **4 December 2026**, Asia/Baku. The production bundle was tested on Windows with Node.js 24.22.3, pnpm 11.25.0, Playwright 1.65.2, and Chrome 158.0.8127.38. Browser tests started a separate loopback server and database.

| Command | Result |
| --- | --- |
| `pnpm.cmd install --frozen-lockfile` | Passed |
| `pnpm.cmd build` | Passed |
| `pnpm.cmd lint` | Passed |
| `pnpm.cmd test` | 16 passed, zero failures or skips |
| `pnpm.cmd test:e2e` | 7 passed in 11.2 seconds, zero failures or skips |
| Production-schema startup | Passed at `http://127.0.0.1:4173/` |

## Verified scenarios

- The browser acceptance test opened the default Azerbaijani dashboard, switched to English, created a fictional perfume and customer, added eight units, and sold two. The remaining balance was six and dashboard revenue increased by 139.50 AZN. The sale appeared in the customer's purchase history.
- The test downloaded a CSV and a Russian-language XLSX, inspected their contents, and verified persisted state after refresh. The application retained the language and theme preferences.
- Browser checks covered dashboard, catalog and checkout at 390, 768, 1024, 1440 and 1920 pixels in Azerbaijani, Russian and English. A Russian mobile dashboard overflow detected during verification was fixed and the width matrix passed afterward.
- The employee test confirmed that finance is denied while checkout remains accessible. Server tests verified session expiry and sign-out, store boundaries, protected business fields, malformed records, exact sales totals and stock movements, idempotent retries, and durable records after restart.
- SQLite tests also covered one-time receiving, partial refund and COGS adjustments, transfer approval and inventory conservation, notification acknowledgments, and reconciliation of the seeded sale and stock records.

Ten [screenshots](screenshots) were captured from the production bundle, including the sales basket, English/Azerbaijani/Russian dashboards, mobile and dark theme.

This release was verified as a local demo. Testing covers the workflows above. A full accessibility audit, load test, production security assessment, and independent linguistic review remain outside the verified scope.
