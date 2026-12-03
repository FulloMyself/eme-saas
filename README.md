# EME SaaS (QuoteFlow pilot in progress)

Foundation for EME QuoteFlow and EME StockFlow. See `docs/` for architecture, database design and ADRs.
The portfolio README defines direction; this file records the current implementation.

## Implemented
- npm-workspaces monorepo layout (`apps/`, `services/api`, `packages/`)
- Express API: request IDs, helmet, JSON size limit, CSRF origin check, rate-limited auth, central error handler
- Register (creates user + business + owner membership in one transaction), login, logout, `/me`
- Cookie sessions with hashed tokens and revocation
- Role/permission model, tenant context middleware (membership required), tenant profile read/update
- Audit log writes for tenant creation, update and login
- Role-selected EME platform console from the shared app entry point, protected by a server-configured admin email allowlist; review workspaces, users and platform activity, suspend/reactivate workspaces, and disable/reactivate user accounts with session revocation
- Internal QuoteFlow subscription billing: 14-day trials, 7-day grace handling, tenant API access pause after grace, Admin-managed plan/status/payment records and subscription metrics; tenants can request draft tiers for EME follow-up, and Admins can review recent requests. No live payment gateway or automatic charges
- Paid plan catalog is internal and unpublished. Prices are draft proposals; quotas and entitlements are not enforced. Existing workspaces remain grandfathered until the reviewed trial backfill is explicitly applied
- Local `seed:platform-admin` command creates the allowlisted EME Admin User without a tenant or membership; the initial password is entered privately in the terminal
- QuoteFlow customer directory and catalogue item CRUD APIs with tenant isolation and audit events; tenants can download branded PDFs containing selected or all active catalogue items
- QuoteFlow quotation creation, draft editing, listing, detail retrieval and controlled status transitions
- Convert accepted quotations into invoices; record full or partial manual payments transactionally
- Tenant-authorised quotation and invoice PDF downloads
- QuoteFlow React app with a branded public landing page and logo/favicon, sign-in, tenant profile settings, customer/catalogue maintenance, catalogue PDF sharing, catalogue-linked multi-line quotation drafting/editing, invoices and payment tracking
- Tenant users can update personal details, change login email after Resend verification, and securely record an immutable South African ID number; workspace owners/admins manage shared business details and the write-once CIPC registration number
- Customer records are managed by tenant users and are not login accounts; records support contact details, legal names, and billing/delivery addresses
- Shared API client, types and request validation packages
- Render Blueprint for a same-origin full-stack pilot; production frontend assets are served by the API service
- Manual GitHub Pages workflow with project-site base-path and SPA fallback support for a later frontend migration

## Not yet built
Password reset, live subscription checkout/payment gateways, approved plan prices and enforced entitlements, public share links, business logo upload, StockFlow, and production launch operations.

## Run it
```bash
npm install
# Create services/api/.env and configure MONGODB_URI
# Set PLATFORM_ADMIN_EMAILS in services/api/.env to the EME administrator email(s)
npm run seed:platform-admin -w services/api # set exactly one allowlisted email; prompts privately for password
npm run seed:billing-plans -w services/api # dry run; add -- --apply --confirm-missing=<count> to create missing plans
npm run backfill:tenant-trials -w services/api # dry run and print eligible count + target fingerprint
npm run dev:api                        # http://localhost:4000/health
npm run dev:quoteflow                  # http://localhost:5173
npm test                               # unit + integration
```
The seed command refuses to overwrite an existing account. Public registration is disabled for addresses in `PLATFORM_ADMIN_EMAILS`; provision those accounts with the seed command.
To enable login-email changes, configure `RESEND_API_KEY` and a verified-domain `EMAIL_FROM`. To enable ID capture, configure a unique 32-byte key as 64 hex characters in the runtime secret manager via `PERSONAL_DATA_ENCRYPTION_KEY`; keep it stable and backed up, and do not rotate it without a planned data migration. Leaving it blank disables ID capture. Never put production secrets in source control or chat.
Set `APP_BASE_URL` to the public QuoteFlow URL; production email verification links require HTTPS.
`MONGODB_URI` must point to a replica set (MongoDB Atlas already is; for local use `mongod --replSet rs0` then `rs.initiate()`), because registration and Admin seeding use transactions.
Billing plan seeding is idempotent and only creates missing, unpublished definitions. To apply, first review the dry-run count, then pass the exact count with `--apply --confirm-missing=<count>`. The trial backfill is also dry-run by default; only run it against production after reviewing the eligible workspace count and fingerprint and receiving explicit approval. Apply with `npm run backfill:tenant-trials -w services/api -- --apply --confirm-count=<count> --confirm-hash=<fingerprint>`. The backfill assigns one 14-day trial only to non-closed workspaces without a current QuoteFlow subscription; it does not change existing subscriptions.

## Deployment direction
The root `render.yaml` defines one Render Web Service that builds the QuoteFlow frontend and serves it with the API on the same origin. This preserves the current secure cookie-session flow. Render supplies `RENDER_EXTERNAL_URL`, which is used for the app URL and allowed origin. The Blueprint keeps database and platform credentials out of source; configure `MONGODB_URI` and `PLATFORM_ADMIN_EMAILS` in Render, and configure Resend and the stable ID-encryption key there when ready. The Free plan is suitable for a pilot but may spin down after inactivity.

The manual `Prepare QuoteFlow for GitHub Pages` workflow is a frontend option. It builds with the project-site base path (default `/eme-saas/`) and SPA `404.html` fallback. Set the `VITE_API_BASE_URL` repository variable before running it. Sign-in is not supported between the default `github.io` frontend and `onrender.com` API: the app uses `SameSite=Lax` session cookies, which browsers do not send for this cross-site setup. Use the same-origin Render deployment for sign-in, or configure a shared custom domain for the frontend and API, including the API's `CLIENT_ORIGINS`. Set `VITE_BASE_PATH` to `/` if Pages later uses a custom domain at the site root.

## Test status
- API unit tests: 38 passing, including credentialed CORS, Render environment configuration, full-stack SPA serving, South African ID validation/encryption, email delivery behavior, trial/grace expiry, paused tenant API access and multi-page catalogue PDF generation.
- QuoteFlow invoice, partial/final payment, overpayment rejection and PDF download smoke-tested against the configured MongoDB replica set; temporary test records were removed.
- Integration coverage includes profile permissions, locked identity/CIPC data, email verification, customer addresses, platform billing initialization, tenant access, catalogue PDF selection/isolation and non-mutating plan requests. Execution remains blocked at `mongodb-memory-server` startup while its MongoDB binary downloads; those integration cases did not execute in this environment.
- QuoteFlow frontend production build and lint: passing.
