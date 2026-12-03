# EME SaaS --- System Architecture

**Parent company:** Established Media And Enterprises (EME)\
**Software division:** EME Software\
**Document status:** Proposed architecture --- approval required before
implementation\
**Version:** 0.1.0\
**Last reviewed:** 3 December 2026\
**Primary market:** South Africa\
**Initial products:** EME QuoteFlow and EME StockFlow\
**Related document:** [`database-design.md`](./database-design.md)\
**Portfolio source of truth:** [`README.md`](../README.md)

------------------------------------------------------------------------

## 1. Purpose and scope

This document defines the proposed system architecture for EME's
subscription-based software portfolio. It turns the portfolio direction
in the root README into an implementation blueprint for the first two
products:

1.  **QuoteFlow:** quotations, invoices, customers, payment records and
    document sharing.
2.  **StockFlow:** product inventory, suppliers, locations, stock
    movements and stock reporting.

The architecture also establishes a reusable foundation, called **EME
SaaS Core**, for identity, business tenants, memberships, permissions,
subscriptions, payment processing, notifications and audit events.

This is a living design document. It describes intended architecture,
not implemented functionality. Update it when a material technical
decision changes.

### In scope

-   Web application architecture.
-   API and backend module boundaries.
-   Authentication and tenant authorisation.
-   Shared platform capabilities.
-   QuoteFlow and StockFlow boundaries.
-   External service integrations.
-   Deployment environments and operational practices.
-   Security, privacy, testing and release requirements.

### Out of scope for the first release

-   Microservices and event-streaming infrastructure.
-   Native Android/iOS applications.
-   A full accounting, payroll or tax-filing platform.
-   Automatic stock deduction when a quotation is merely created or
    sent.
-   Direct storage of card credentials.
-   Building all twelve portfolio concepts simultaneously.

------------------------------------------------------------------------

## 2. Architecture principles

1.  **MVP first:** implement only what the first products need.
2.  **Modular monolith:** maintain clear module boundaries without
    premature distributed-system complexity.
3.  **Tenant isolation by design:** every tenant-owned operation is
    authorised and scoped on the server.
4.  **Secure defaults:** deny access unless authentication, membership
    and permission checks succeed.
5.  **One source of truth:** important business records are stored once
    and referenced by stable IDs.
6.  **Auditable changes:** financial and inventory history is traceable;
    corrections are represented explicitly.
7.  **Provider independence:** payment providers sit behind an internal
    billing interface.
8.  **Incremental shared services:** EME SaaS Core grows only when a
    real product requirement justifies it.
9.  **South African readiness:** support ZAR, local business details,
    appropriate date/time handling and local payment methods.
10. **Preserve working software:** inspect existing repositories and
    functionality before introducing or replacing code.

------------------------------------------------------------------------

## 3. High-level system context

``` text
                         EME PUBLIC WEBSITE
                       eme4you.co.za/software
                                  |
                   Product landing pages / sign-up
                                  |
             +--------------------+--------------------+
             |                                         |
       QUOTEFLOW WEB APP                         STOCKFLOW WEB APP
       React + Vite                              React + Vite
             |                                         |
             +--------------------+--------------------+
                                  |
                           EME SAAS API
                       Node.js + Express
                                  |
        +-------------------------+--------------------------+
        |                         |                          |
   SAAS CORE MODULES        QUOTEFLOW MODULE             STOCKFLOW MODULE
   - Authentication         - Customers                  - Products
   - Tenants                 - Catalogue items            - Categories
   - Memberships             - Quotations                  - Suppliers
   - Permissions             - Invoices                    - Locations
   - Billing                 - Payments                    - Movements
   - Notifications           - Document PDFs               - Adjustments
   - Audit                   - Sequences                   - Purchase orders
        |                         |                          |
        +-------------------------+--------------------------+
                                  |
                            MONGODB ATLAS
                                  |
           +----------------------+----------------------+
           |                      |                      |
      PAYFAST /             EMAIL PROVIDER          PRIVATE OBJECT
      PAYSTACK                                      STORAGE
```

External providers communicate with the API through authenticated
server-to-server integrations and verified webhooks. Browsers must never
be trusted to confirm payment, subscription status or inventory
balances.

------------------------------------------------------------------------

## 4. Recommended technology stack

  -----------------------------------------------------------------------
  Layer                   Proposed technology     Architectural notes
  ----------------------- ----------------------- -----------------------
  Frontend                React + Vite            Separate QuoteFlow and
                                                  StockFlow applications

  Styling                 Tailwind CSS            Shared design tokens
                                                  and reusable UI
                                                  components

  Client routing          React Router            Product-specific route
                                                  trees

  Server state            TanStack Query or       Cache API data; do not
                          equivalent              treat browser cache as
                                                  authority

  Backend                 Node.js + Express       REST API in a modular
                                                  monolith

  Database                MongoDB Atlas           Managed document
                                                  database

  ODM                     Mongoose                Schemas, validation,
                                                  indexes and model
                                                  middleware where
                                                  appropriate

  Validation              Zod or Joi              Validate request
                                                  bodies, params and
                                                  query strings

  Authentication          Secure server-managed   Final choice requires a
                          sessions or short-lived documented security
                          access tokens with      decision
                          refresh strategy        

  PDF generation          PDFKit or Puppeteer     Choose after testing
                                                  layout, hosting and
                                                  font requirements

  File storage            Private S3-compatible   Store private PDFs and
                          storage                 uploaded logos outside
                                                  public web roots

  Payments                PayFast first; Paystack Verify current merchant
                          considered second       eligibility and
                                                  provider requirements

  Email                   Transactional email     Verify deliverability,
                          provider                processing terms and
                                                  data location

  Testing                 Vitest/Jest, Supertest  Unit, API integration
                          and Playwright          and browser workflow
                                                  tests

  Source control          GitHub                  Protected main branch
                                                  and reviewed changes

  Hosting                 Managed Node/frontend   Choose after comparing
                          hosting                 price, uptime, region
                                                  and operational fit
  -----------------------------------------------------------------------

These are proposed choices, not binding vendor commitments. Record final
choices in architecture decision records (ADRs).

### Currency and time conventions

-   Store monetary values as integer minor units (cents) wherever
    practical, with an explicit ISO currency code such as `ZAR`.
-   Avoid JavaScript floating-point arithmetic for money.
-   Store event timestamps in UTC.
-   Display dates/times using the business's configured timezone;
    default new South African business accounts to
    `Africa/Johannesburg`.
-   Keep date-only values (for example, invoice due date) distinct from
    timestamps.

------------------------------------------------------------------------

## 5. Application and repository structure

A monorepo is the preferred starting point because the first two
products share authentication, tenants, billing and UI patterns.

``` text
eme-saas/
├── apps/
│   ├── quoteflow/
│   │   └── client/
│   └── stockflow/
│       └── client/
├── services/
│   └── api/
│       ├── src/
│       │   ├── config/
│       │   ├── middleware/
│       │   ├── modules/
│       │   │   ├── auth/
│       │   │   ├── users/
│       │   │   ├── tenants/
│       │   │   ├── memberships/
│       │   │   ├── permissions/
│       │   │   ├── billing/
│       │   │   ├── payments/
│       │   │   ├── notifications/
│       │   │   ├── audit/
│       │   │   ├── quoteflow/
│       │   │   └── stockflow/
│       │   ├── shared/
│       │   ├── app.js
│       │   └── server.js
│       └── tests/
├── packages/
│   ├── shared-ui/
│   ├── shared-validation/
│   ├── shared-types/
│   ├── api-client/
│   └── shared-config/
├── docs/
│   ├── architecture/
│   ├── decisions/
│   ├── api/
│   ├── security/
│   ├── products/
│   └── operations/
├── infrastructure/
│   ├── deployment/
│   └── scripts/
├── .gitignore
├── package.json
└── README.md
```

### Module ownership

Each backend module should own its routes, controllers, services, data
models, validation schemas and tests. A module must not reach into
another module's internal model implementation merely because it is
convenient.

Use explicit service interfaces for cross-module operations. For
example, QuoteFlow should request an inventory reservation through a
StockFlow service boundary rather than directly editing StockFlow
product quantities.

------------------------------------------------------------------------

## 6. Backend module responsibilities

  -----------------------------------------------------------------------
  Module                  Responsibilities        Must not do
  ----------------------- ----------------------- -----------------------
  Auth                    Registration, login,    Decide product
                          logout, password reset, entitlements without
                          session lifecycle       Billing

  Users                   User profile and        Own tenant business
                          account-level settings  profile

  Tenants                 Business profile,       Assume a user belongs
                          tenant lifecycle and    to a tenant
                          settings                

  Memberships             User-to-tenant          Trust a client-provided
                          relationship, roles and role
                          status                  

  Permissions             Central permission      Bypass tenant
                          evaluation              membership checks

  Billing                 Plans, subscriptions,   Trust browser payment
                          entitlements and        redirects
                          lifecycle               

  Payments                Gateway adapters,       Store raw card
                          transaction records and credentials
                          webhooks                

  Notifications           Email and in-app        Send secrets or
                          notification dispatch   unnecessary personal
                                                  data

  Audit                   Append-only             Become a
                          business/security event general-purpose
                          history                 application log

  QuoteFlow               Customers, catalogue,   Modify StockFlow
                          quotations, invoices    collections directly
                          and payment allocation  

  StockFlow               Products, suppliers,    Silently overwrite
                          locations and stock     stock history
                          ledger                  
  -----------------------------------------------------------------------

### Request processing sequence

For a protected tenant endpoint:

1.  Receive request over HTTPS.
2.  Apply request-size limits, CORS policy and rate limits.
3.  Authenticate the user.
4.  Resolve the requested tenant context.
5.  Verify active membership and an active tenant status.
6.  Verify the required role/permission.
7.  Validate route parameters, query and request body.
8.  Call the owning module's service.
9.  Apply tenant-scoped database operations.
10. Write audit events for material actions.
11. Return a consistent response without exposing internal errors.

The tenant ID in a URL or request body is only a selector. It is never
proof of access.

------------------------------------------------------------------------

## 7. Authentication, tenant context and permissions

### User and tenant model

-   A **user** is an individual login identity.
-   A **tenant** is a business or organisation account.
-   A **membership** links a user to a tenant and records their role and
    status.
-   A user may belong to multiple tenants.
-   A tenant may have multiple users.
-   A subscription is associated with a tenant and a product, not merely
    with an individual browser session.

### Initial roles

  -----------------------------------------------------------------------
  Role                                Typical access
  ----------------------------------- -----------------------------------
  `owner`                             Full tenant administration, billing
                                      and product access

  `admin`                             Manage users and most business
                                      data; billing access configurable

  `manager`                           Manage operational records and
                                      reports

  `staff`                             Perform permitted day-to-day tasks

  `viewer`                            Read-only access to explicitly
                                      permitted records
  -----------------------------------------------------------------------

Permissions should be granular even if the first release uses role-based
defaults. Example permissions include `quotations.create`,
`quotations.send`, `invoices.issue`, `payments.record`,
`inventory.adjust`, `inventory.view` and `members.manage`.

These roles are tenant-scoped and do not grant EME platform access. The
internal platform console uses the server-configured
`PLATFORM_ADMIN_EMAILS` allowlist. Platform actions are authenticated and
audited separately; suspending a tenant blocks its tenant APIs without
deleting its memberships or business records.

### Session security

The final authentication approach must be documented before
implementation. Preferred browser approach:

-   Use secure, HTTP-only cookies for session or refresh credentials.
-   Set `Secure` in production and an appropriate `SameSite` policy.
-   Protect state-changing cookie-authenticated requests against CSRF.
-   Rotate session/refresh credentials after use where applicable.
-   Revoke sessions on logout, password reset and security-sensitive
    events.
-   Never store long-lived secrets in `localStorage`.
-   Apply login and password-reset rate limits.
-   Use a recognised password hashing algorithm such as Argon2id or
    bcrypt with a current, appropriate work factor.
-   Do not log passwords, reset tokens, session tokens or full
    authentication headers.

------------------------------------------------------------------------

## 8. Subscription and billing architecture

### Internal billing model

The product applications ask the Billing module whether a tenant has
access to a feature. The module evaluates the tenant's subscription,
product, plan, status, limits and any grace-period rules.

Do not hard-code plan checks throughout frontend components or product
controllers. Use a central entitlement service.

Example entitlement names:

-   `quoteflow.quotations.monthly_limit`
-   `quoteflow.invoices.monthly_limit`
-   `quoteflow.users.max`
-   `stockflow.products.max`
-   `stockflow.locations.max`
-   `stockflow.reports.advanced`

### Subscription lifecycle

The initial state vocabulary is:

-   `pending`
-   `trialing`
-   `active`
-   `past_due`
-   `grace_period`
-   `suspended`
-   `cancelled`
-   `expired`

Define allowed transitions explicitly. For example, a new subscription
may be pending until a verified provider event confirms payment. A
failed renewal may move an active subscription to `past_due`, then
`grace_period`, and later `suspended` or `expired` according to the
published policy.

A cancellation request should record whether access ends immediately or
at the paid-through date. Preserve subscription history.

### Payment provider adapter

Define a common internal interface, for example:

``` js
const paymentProvider = {
  createCheckoutSession: async (input) => {},
  verifyWebhook: async (request) => {},
  fetchTransaction: async (providerReference) => {},
  requestRefund: async (input) => {},
  cancelRecurringPayment: async (input) => {}
};
```

This is an interface illustration, not a claim that every provider
supports every operation. Implement only operations documented and
supported by the selected provider.

### Webhook processing

1.  Receive webhook on a dedicated endpoint.
2.  Verify provider signature/authentication using the raw request body
    where required.
3.  Validate event type and required fields.
4.  Persist the provider event ID with a unique constraint.
5.  Reject or safely ignore duplicate events.
6.  Retrieve/verify transaction details with provider if required.
7.  Update internal payment and subscription state in a database
    transaction where possible.
8.  Record an audit event.
9.  Acknowledge only after the event is safely recorded/queued.
10. Support retries and reconciliation for delayed or failed processing.

A successful browser redirect is not proof of payment. A provider event
must not grant access until verified.

------------------------------------------------------------------------

## 9. QuoteFlow architecture and workflows

### Core domain

-   Customer records.
-   Reusable catalogue items for products/services.
-   Quotations and quotation line snapshots.
-   Invoices and invoice line snapshots.
-   Payment records and allocations.
-   Document numbering sequences.
-   PDF rendering and secure document delivery.

### Quotation workflow

``` text
DRAFT -> SENT -> ACCEPTED
             \-> DECLINED
             \-> EXPIRED
             \-> CANCELLED
```

Only valid transitions are allowed. A quotation may be edited while
draft. After it is sent or accepted, material changes should create a
new version or a controlled revision rather than silently changing what
the customer saw.

### Invoice workflow

``` text
DRAFT -> ISSUED -> PARTIALLY_PAID -> PAID
                 \-> OVERDUE
                 \-> VOID
```

Define exact transitions and how partial payments, reversals, credit
notes and write-offs are handled. An issued invoice should not be
silently deleted or rewritten. Corrections must preserve the original
record and create an appropriate adjustment trail.

### Document generation

-   Render documents on the server from validated persisted records.
-   Store a snapshot of the rendered document or a versioned
    representation where appropriate.
-   Use private object storage for customer-specific documents.
-   Generate short-lived signed download links or stream files after
    authorisation.
-   Do not expose predictable public object-storage paths.
-   Record document generation and sharing events.
-   Avoid placing sensitive customer details in public URLs.

### Money calculations

-   Use integer minor units for monetary amounts.
-   Store currency on each financial document.
-   Store tax rate and tax amount snapshots on line items/documents.
-   Define rounding rules once and test them.
-   Preserve the description, quantity, unit price, discount and tax
    details that were used when the document was issued.
-   Do not silently change historical totals when a catalogue item is
    edited.

Tax invoice and VAT behaviour must be reviewed against current SARS
requirements before being marketed as compliant.

------------------------------------------------------------------------

## 10. StockFlow architecture and workflows

### Core domain

-   Inventory products and categories.
-   Suppliers.
-   Stock locations.
-   Stock movement ledger.
-   Stock adjustments.
-   Purchase orders and receipt records.
-   Reorder thresholds and stock reports.

### Inventory ledger principle

The stock movement ledger is the authoritative history of quantity
changes. A cached or materialised on-hand balance may be maintained for
performance, but it must be reconcilable to the ledger.

A movement should record at least:

-   Tenant.
-   Product.
-   Location.
-   Movement type.
-   Quantity delta.
-   Unit/cost information where relevant.
-   Source/reference document.
-   Reason.
-   Actor.
-   Timestamp.
-   Reversal relationship when applicable.

Do not delete or edit a posted stock movement to correct it. Create a
compensating/reversal movement with a reason and reference to the
original.

### Stock movement types

Examples:

-   `opening_balance`
-   `receipt`
-   `issue`
-   `adjustment_in`
-   `adjustment_out`
-   `transfer_in`
-   `transfer_out`
-   `sale`
-   `return_in`
-   `reversal`

The exact list and rules should be confirmed during implementation.
Quantities should be positive in the input command; the service
determines the signed ledger delta from the movement type.

### Concurrency

Stock changes must be safe when two users update the same
product/location at the same time. Use MongoDB transactions where
supported and an atomic conditional update or version check for the
balance. Reject an issue that would create a negative balance unless the
tenant has explicitly enabled backorders/negative stock.

### QuoteFlow integration rule

-   A quotation does not deduct stock.
-   A draft or sent invoice does not automatically deduct stock.
-   A confirmed order/fulfilment action may request a stock reservation
    or deduction.
-   The action must be idempotent and reference the originating
    QuoteFlow document.
-   If the integration fails, show a visible pending/error state and
    provide a safe retry/reconciliation path.
-   Never silently create duplicate deductions.

The initial release may keep QuoteFlow and StockFlow operationally
separate. Integrate only after both products have stable standalone
workflows.

------------------------------------------------------------------------

## 11. API design conventions

Use a versioned REST API, initially `/api/v1`.

Example route groups:

``` text
/api/v1/auth/*
/api/v1/users/me
/api/v1/tenants/*
/api/v1/tenants/:tenantId/members/*
/api/v1/tenants/:tenantId/billing/*
/api/v1/tenants/:tenantId/quoteflow/customers/*
/api/v1/tenants/:tenantId/quoteflow/quotations/*
/api/v1/tenants/:tenantId/quoteflow/invoices/*
/api/v1/tenants/:tenantId/stockflow/products/*
/api/v1/tenants/:tenantId/stockflow/stock-movements/*
/api/v1/webhooks/payfast
/api/v1/webhooks/paystack
```

### API conventions

-   Use plural resource names.
-   Use consistent HTTP status codes.
-   Validate every request at the API boundary.
-   Use pagination for list endpoints.
-   Support filtering and sorting through documented allowlists.
-   Return stable machine-readable error codes and safe messages.
-   Include request/correlation IDs in logs and error responses.
-   Use idempotency keys for operations that create financial or
    inventory effects.
-   Do not return database internals, secrets or unnecessary personal
    information.
-   Do not accept arbitrary MongoDB filters from clients.

Example response envelope:

``` json
{
  "data": {},
  "meta": {
    "requestId": "server-generated-id"
  }
}
```

Example error:

``` json
{
  "error": {
    "code": "TENANT_ACCESS_DENIED",
    "message": "You do not have permission to perform this action."
  },
  "meta": {
    "requestId": "server-generated-id"
  }
}
```

The exact response convention can be changed before coding, but it must
be consistent across modules.

------------------------------------------------------------------------

## 12. File storage and notifications

### File storage

-   Use private buckets/containers by default.
-   Store object keys and metadata in MongoDB, not file bytes in
    ordinary business documents.
-   Validate file type, size and content where practical.
-   Generate random object keys; do not use user-supplied filenames as
    storage paths.
-   Scan uploads where the selected hosting environment supports it.
-   Authorise access before generating a short-lived signed URL.
-   Define retention and deletion rules.
-   Keep backups and test restore procedures.

### Notifications

Initial channels: - Transactional email. - In-app notifications where
useful.

WhatsApp notifications may be considered later using an approved
provider and the applicable WhatsApp Business rules. Do not automate
personal WhatsApp accounts or imply that WhatsApp messages are sent
until the integration is implemented and approved.

Notifications should be queued/retried, logged with delivery status and
designed to avoid duplicate sends.

------------------------------------------------------------------------

## 13. Environments and deployment

### Current QuoteFlow deployment direction

The initial deployment uses one Render Node Web Service from the monorepo root. The build compiles the React/Vite app, and Express serves the resulting static files and API from one origin. This keeps the current HTTP-only, secure cookie session same-origin and avoids cross-origin authentication for the pilot. `render.yaml` contains the Blueprint; production secrets are configured in Render, not committed.

The frontend has a manual GitHub Pages workflow for a later migration. GitHub Pages project paths require a Vite base path and SPA fallback. Before switching the live frontend, use a custom domain arrangement that keeps the frontend and API same-site, allowlist the frontend origin in the API, and test credentialed CORS/cookie behavior. The default `github.io` frontend and `onrender.com` API are cross-site and may be affected by third-party-cookie blocking.

The Render Free plan is a pilot option, not an uptime commitment; choose an always-on plan before production launch.

Maintain separate environments:

  -----------------------------------------------------------------------
  Environment             Purpose                 Data
  ----------------------- ----------------------- -----------------------
  Local development       Individual development  Synthetic/test data
                          and debugging           

  Staging                 Release candidate and   Synthetic or
                          end-to-end testing      appropriately
                                                  anonymised data

  Production              Live customer service   Real customer data
  -----------------------------------------------------------------------

### Environment variables

Keep secrets outside source control. Configure environment variables in a
local `.env` file or the deployment platform's secret manager; never commit
real values.

Likely configuration groups:

``` text
NODE_ENV
PORT
MONGODB_URI
APP_BASE_URL
QUOTEFLOW_APP_URL
STOCKFLOW_APP_URL
SESSION_SECRET
COOKIE_DOMAIN
EMAIL_PROVIDER_API_KEY
PAYFAST_MERCHANT_ID
PAYFAST_MERCHANT_KEY
PAYFAST_PASSPHRASE
PAYSTACK_SECRET_KEY
OBJECT_STORAGE_ENDPOINT
OBJECT_STORAGE_BUCKET
OBJECT_STORAGE_ACCESS_KEY
OBJECT_STORAGE_SECRET_KEY
```

Only add variables for integrations actually selected. Never commit real
values.

### Deployment requirements

-   HTTPS.
-   Production secrets managed through hosting secret storage.
-   Database network access restricted appropriately.
-   Database backups enabled and restore-tested.
-   Health and readiness endpoints.
-   Structured logs and error monitoring.
-   Deployment rollback procedure.
-   Database migration/index rollout plan.
-   Staging verification before production release.

Do not assume a hosting provider, region or data-residency property
until it has been checked.

------------------------------------------------------------------------

## 14. Security, POPIA and operational controls

Before public launch, complete a security and privacy review that
includes:

-   Authentication and session security.
-   Tenant isolation and object-level authorisation.
-   Rate limiting and abuse protection.
-   Input validation and output encoding.
-   CSRF, XSS, injection and access-control testing.
-   Secure file access.
-   Dependency and secret scanning.
-   Backup and restore testing.
-   Audit logging and incident response.
-   Privacy notice, terms and data-retention rules.
-   Operator agreements and third-party processing review where
    applicable.
-   Data subject request handling.
-   Breach response process.
-   Cross-border data processing assessment where relevant.

EME should not claim POPIA compliance merely because controls are listed
here. Legal and operational documents and actual practices must be
reviewed and maintained.

------------------------------------------------------------------------

## 15. Testing strategy

### Required test layers

1.  **Unit tests:** calculations, permission rules, state transitions
    and validation.
2.  **Module integration tests:** service + database behaviour.
3.  **API tests:** authentication, authorisation, validation, pagination
    and error cases.
4.  **Tenant-isolation tests:** attempt cross-tenant reads and writes
    for every important resource.
5.  **Payment tests:** invalid signatures, duplicate webhooks, delayed
    events, amount mismatch, refund and failure scenarios.
6.  **Inventory tests:** concurrent issues, insufficient stock,
    reversal, duplicate requests and balance reconciliation.
7.  **Document tests:** totals, rounding, tax snapshots, PDF rendering
    and access control.
8.  **End-to-end tests:** sign-up, create business, create quote, issue
    invoice, record payment, create product and record stock movements.
9.  **Security tests:** common web vulnerabilities and role/permission
    bypass attempts.
10. **Recovery tests:** backup restoration and deployment rollback.

### Minimum release gates

A product cannot be marked ready for public launch until:

-   Tenant-isolation tests pass.
-   Authentication and permission tests pass.
-   Critical financial calculations are covered.
-   Critical inventory calculations are covered for StockFlow.
-   Payment notifications are verified and idempotent.
-   Private files cannot be accessed by unauthorised users.
-   Backup and restore are tested.
-   Terms, privacy and support information are available.
-   Known critical/high severity defects are resolved or formally
    accepted with mitigation.
-   Pilot feedback has been reviewed.

------------------------------------------------------------------------

## 16. Observability and support

Capture: - API request rate, latency and error rate. - Background job
failures and retry counts. - Payment/webhook processing outcomes. -
Email delivery outcomes. - Database connection and query health. -
Product-specific critical workflow failures.

Logs must not contain passwords, tokens, card data, full payment secrets
or unnecessary personal information.

Use request IDs to trace a user-reported issue across API logs and
background tasks. Provide a support process for subscription disputes,
document access, data export and account closure.

------------------------------------------------------------------------

## 17. Scalability and future portfolio growth

The modular monolith should support the twelve concepts without forcing
every product into one large shared domain.

Potential future modules include:

-   BizManager
-   TenderReady
-   StaffDesk
-   LodgeManager
-   FieldOps
-   BookEasy
-   RentFlow
-   CVMaker Pro
-   ContractsZAR Pro
-   ChatDesk

Before adding a product: 1. Validate demand. 2. Identify whether it
needs a new module or a new application. 3. Reuse identity, tenant and
billing services where appropriate. 4. Keep product data and permissions
explicitly separated. 5. Confirm the product's legal, privacy and
operational requirements. 6. Estimate hosting, support and maintenance
costs.

Extract a module into a separate service only when justified by
independent scaling, reliability, security boundaries, deployment needs
or team ownership.

------------------------------------------------------------------------

## 18. Architecture decisions to confirm before coding

  -----------------------------------------------------------------------
  ID                Decision          Proposed          Status
                                      direction         
  ----------------- ----------------- ----------------- -----------------
  ADR-001           Repository        Monorepo          Proposed
                    strategy                            

  ADR-002           Backend topology  Modular monolith  Proposed

  ADR-003           Database          MongoDB Atlas +   Proposed
                                      Mongoose          

  ADR-004           Authentication    Secure HTTP-only  To validate
                                      cookie-based      
                                      session/refresh   
                                      strategy          

  ADR-005           Tenant model      User + tenant +   Proposed
                                      membership        

  ADR-006           Money storage     Integer minor     Proposed
                                      units + currency  
                                      code              

  ADR-007           Inventory source  Append-only stock Proposed
                    of truth          movement ledger + 
                                      reconciled        
                                      balance           

  ADR-008           Payments          PayFast first;    To validate
                                      Paystack          against current
                                      evaluated second  provider docs

  ADR-009           File storage      Private           To select
                                      S3-compatible     
                                      object storage    

  ADR-010           PDF engine        PDFKit or         To test
                                      Puppeteer after   
                                      proof of concept  

  ADR-011           Hosting and data  Select after      Open
                    region            cost/security     
                                      review            

  ADR-012           Frontend          Separate product  Proposed
                    deployment        apps              
  -----------------------------------------------------------------------

Record each final decision in `docs/decisions/ADR-NNN-title.md` with
context, options, decision, consequences and date.

------------------------------------------------------------------------

## 19. Implementation sequence

1.  Inspect the actual repository and existing assets.
2.  Confirm the repository structure and package manager.
3.  Approve ADRs for authentication, tenant model, deployment and
    database.
4.  Create linting, formatting, environment and test foundations.
5.  Implement users, tenants, memberships and authorisation.
6.  Implement billing plans and entitlement checks without enabling live
    charges yet.
7.  Implement QuoteFlow domain and core workflows.
8.  Pilot QuoteFlow with test data and selected businesses.
9.  Implement StockFlow domain and ledger.
10. Add integration only after standalone workflows are reliable.
11. Complete security, privacy, backup and release checks.

**Development rule:** make small, reviewable changes. Before editing a
file, inspect its current contents. Do not replace an existing project
or remove working features without explicit approval.

------------------------------------------------------------------------

## 20. Change log

  -----------------------------------------------------------------------
  Version                 Date                    Changes
  ----------------------- ----------------------- -----------------------
  0.1.0                   3 December 2026         Initial proposed
                                                  architecture for EME
                                                  SaaS Core, QuoteFlow
                                                  and StockFlow

  -----------------------------------------------------------------------
