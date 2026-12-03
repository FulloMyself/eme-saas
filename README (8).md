# EME Software Division
## Portfolio Strategy, Architecture & Development Roadmap

**Parent company:** Established Media And Enterprises (EME)  
**Software division:** EME Software  
**Document type:** Living project README and development reference  
**Version:** 0.1.0  
**Status:** Living product/architecture plan — QuoteFlow pilot implementation is in progress  
**Primary market:** South Africa  
**Development model:** Founder-led, supported by AI coding tools  
**Initial technology direction:** MERN stack

---

## 1. Purpose of this repository

This repository is intended to become the shared foundation for a portfolio of subscription-based software products owned and operated by Established Media And Enterprises.

EME's objective is to build useful, secure and commercially sustainable SaaS applications that solve practical problems for South African businesses and individuals. The products should generate recurring revenue through monthly and annual subscriptions, with optional onboarding, premium features, integrations and enterprise services.

This README is the **living source of truth for portfolio direction**. It should be reviewed and updated as decisions are made, customer feedback is collected, features are implemented and the architecture evolves.

> **Important:** This document describes the intended direction. It is not evidence that any feature, integration, security control or product has already been implemented. Mark features as complete only after implementation and testing.

Current implementation status is tracked in the concise repository [README](./README.md). Code and test evidence—not this roadmap—determine which features are complete.

### Core principles

1. Solve a real, recurring customer problem before adding features.
2. Build a commercially useful minimum viable product (MVP), validate it, then expand.
3. Prioritise South African customer needs, pricing and payment methods.
4. Reuse shared infrastructure where it makes development and maintenance simpler.
5. Keep product modules logically separated so each product can evolve independently.
6. Protect each business customer's data through strict tenant isolation and access control.
7. Avoid premature complexity, including unnecessary microservices and native mobile apps.
8. Preserve existing work: inspect the repository before changing files and avoid destructive rewrites.
9. Use version control, tests, code review and documented deployment procedures.
10. EME should retain ownership and control of its intellectual property, source code, domains and customer relationships, subject to applicable contracts and licences.

---

## 2. Vision and positioning

**Vision:** Build a portfolio of practical, accessible and dependable SaaS products that make everyday business operations easier.

**Positioning:** South African business software designed around practical workflows, straightforward onboarding, transparent pricing and useful support.

**Product philosophy:** Make common business tasks easier without forcing small businesses to adopt complicated enterprise systems.

Potential differentiators:

- South African market awareness and ZAR pricing.
- Simple user experience for people without specialist IT knowledge.
- WhatsApp-friendly sharing and communication where permitted by the relevant APIs.
- Professional documents and useful operational reports.
- Affordable entry-level plans with clear upgrade paths.
- Local support and practical onboarding.
- Connected workflows across EME products where customers choose to use them.

EME must not claim tax, legal, accounting or regulatory compliance until the relevant workflows have been checked against current requirements and, where appropriate, reviewed by qualified professionals.

---

## 3. SaaS portfolio: all 12 ideas

The following twelve concepts form the current opportunity portfolio. They are ideas to assess and potentially develop, not commitments to build all twelve immediately.

| # | Product concept | Main purpose | Primary target customers | Initial priority |
|---|---|---|---|---|
| 1 | **EME BizManager** | All-in-one SME business administration and management | Microbusinesses, freelancers, small retailers and service businesses | Future |
| 2 | **EME TenderReady** | Business compliance document organisation and tender readiness | SMMEs, contractors and suppliers | Future |
| 3 | **EME StaffDesk** | Employee records, attendance, leave and workforce administration | SMEs with small teams | Future |
| 4 | **EME StockFlow** | Inventory, purchasing, suppliers and stock movement control | Retailers, wholesalers and product-based businesses | **Initial product 2** |
| 5 | **EME LodgeManager** | Guesthouse, B&B and small accommodation operations | Guesthouses, lodges and small hotels | Future |
| 6 | **EME FieldOps** | Job cards, technician allocation and field-service workflows | Maintenance, repair and field-service businesses | Future |
| 7 | **EME BookEasy** | Appointment scheduling and service-business management | Salons, spas, barbers and appointment-based providers | Future |
| 8 | **EME RentFlow** | Rental property, tenant, lease and maintenance administration | Private landlords and small property managers | Future |
| 9 | **EME CVMaker Pro** | CV creation and job-application support | Job seekers, graduates and professionals | Existing product expansion candidate |
| 10 | **EME ContractsZAR Pro** | Document and contract template generation and management | Freelancers, SMEs and HR/service providers | Existing product expansion candidate |
| 11 | **EME ChatDesk** | Shared customer communications, lead management and follow-ups | SMEs, agencies, dealerships and service businesses | Future |
| 12 | **EME QuoteFlow** | Quotations, proposals, invoices and payment tracking | Contractors, freelancers, consultants and SMEs | **Initial product 1** |

### Portfolio rules

- Do not begin development of all twelve products in parallel.
- Validate demand before committing to a product.
- Review whether a proposed new product should be a standalone SaaS, a module in an existing product, or an integration.
- Avoid duplicating features without a clear customer or commercial reason.
- Existing EME systems such as CVMaker and ContractsZAR should be assessed before rebuilding them. Preserve useful existing functionality where practical.
- Product names are working names and should be checked for domain, trademark and business-name conflicts before commercial launch.

---

## 4. Initial product priorities

The first two products selected for development are:

1. **EME QuoteFlow** — first MVP and first commercial release.
2. **EME StockFlow** — second MVP, designed to integrate with QuoteFlow.

A shared platform foundation, referred to in this document as **EME SaaS Core**, will be built incrementally to support both products and future portfolio products.

### 4.1 EME QuoteFlow

**Working tagline:** Create. Send. Get Approved. Get Paid.

**Purpose:** Help businesses create professional quotations and invoices, manage customers, track payment status and share documents.

#### Intended MVP scope

- User registration, login and password recovery.
- Business profile, logo and contact details.
- Customer records.
- Reusable product and service catalogue.
- Quotation creation, editing and status tracking.
- Branded PDF quotation generation.
- Invoice creation and conversion from accepted quotations.
- Recording full and partial payments.
- Basic dashboard and sales/payment summaries.
- Secure document sharing and downloadable PDFs.
- Subscription plan enforcement and account billing.
- Basic audit history for important document actions.

#### Later enhancements

- Secure customer acceptance links.
- Electronic signature integration, subject to provider and legal review.
- Recurring invoices and payment reminders.
- Credit notes and additional document types.
- Advanced reporting and exports.
- Accounting integrations.
- StockFlow integration.
- Additional templates and optional AI-assisted descriptions.

#### Indicative monthly pricing

| Plan | Proposed price | Intended packaging |
|---|---:|---|
| Free | R0 | Limited monthly quotes/invoices, small customer limit, one user |
| Starter | R99 | Higher document and customer limits, branded PDFs |
| Professional | R199 | Higher/unlimited fair-use limits, payment tracking, reports and up to 3 users |
| Business | R399 | Expanded user allowance, multiple templates/branches and advanced reports |

Prices and limits are hypotheses. Validate willingness to pay, gateway fees, hosting costs and support costs before launch. Define fair-use limits explicitly.

### 4.2 EME StockFlow

**Working tagline:** Know Your Stock. Control Your Business.

**Purpose:** Give product-based businesses a straightforward way to track stock quantities, suppliers, stock movements and reorder requirements.

#### Intended MVP scope

- Business account and user access.
- Product catalogue with SKU, name, description and category.
- Opening stock entry.
- Stock receiving and stock issuing.
- Supplier records.
- Stock adjustments with mandatory reasons.
- Low-stock thresholds and alerts.
- Stock movement history.
- Basic stock valuation and movement reports.
- Location field/model designed to support future branches.
- Subscription plan enforcement and account billing.

#### Later enhancements

- Purchase orders and supplier order workflows.
- Barcode scanning.
- Multiple branches and inter-location transfers.
- POS integrations.
- Advanced inventory costing.
- QuoteFlow sales integration.
- Supplier and purchasing analytics.

#### Indicative monthly pricing

| Plan | Proposed price | Intended packaging |
|---|---:|---|
| Free | R0 | Up to 25 products, one location, one user |
| Starter | R149 | Up to 200 products, one location, supplier records |
| Professional | R299 | Up to 2,000 products, two locations, up to 5 users, reports |
| Business | R499 | Expanded product allowance, up to 5 locations, up to 10 users and advanced reports |

Prices, product limits and location limits must be validated before launch.

### 4.3 Combined offer

**Working bundle:** EME Business Essentials

Potential bundle contents:

- QuoteFlow Professional.
- StockFlow Professional.
- Shared business profile and customer/product information where authorised.
- Connected sales and stock workflows.
- Combined dashboard.

**Indicative bundle price:** R399 per month, compared with the proposed separate total of R498 per month.

The bundle price is a hypothesis. Confirm the exact feature entitlements, user allowance, tax treatment and economics before publishing it.

### 4.4 Cross-product workflow

A future integrated workflow may operate as follows:

1. A business creates a quotation in QuoteFlow.
2. The customer accepts the quotation.
3. The business confirms the sale or fulfilment.
4. QuoteFlow creates or updates the invoice.
5. StockFlow records the relevant stock deduction.
6. Both products show the appropriate updated information.

**Inventory control rule:** Creating or sending a quotation must not automatically deduct stock. Stock should be reserved or deducted only according to an explicit, configurable order-confirmation or fulfilment workflow. All movements must be traceable.

---

## 5. EME SaaS Core: shared platform foundation

EME SaaS Core is the reusable foundation for identity, business accounts, subscriptions, billing, permissions and common services.

It should be built only as far as the active products need it. Do not over-engineer a general-purpose platform before the first product is validated.

### Initial shared capabilities

- User registration and authentication.
- Business/tenant creation.
- Memberships linking users to businesses.
- Role-based access control.
- Product and plan catalogue.
- Subscription status and entitlements.
- Payment transaction records.
- Payment provider integration.
- Webhook processing.
- Email notifications.
- Audit events.
- Shared validation and UI components where useful.
- Administrative support tools.

### Subscription states

Define and document a consistent subscription lifecycle, including:

- `trialing`
- `pending`
- `active`
- `past_due`
- `grace_period`
- `suspended`
- `cancelled`
- `expired`

The exact state transitions and access rules must be documented and tested. Do not grant paid access based solely on a browser redirect.

### Payment providers

Initial gateway direction:

1. **PayFast:** first integration to investigate and implement for South African payments and recurring card billing.
2. **Paystack:** second provider to investigate and implement where its South African merchant and payment-method support meets EME's needs.

Stripe should not be assumed to be directly available to a South African entity without checking current eligibility and account requirements. Paystack is a relevant Stripe-connected option to evaluate.

All provider integrations must be based on current official documentation and merchant approval.

#### Payment implementation requirements

- Verify payment notifications/webhooks on the server.
- Validate signatures or authentication mechanisms as documented by the provider.
- Verify transaction status and amount with the provider where required.
- Use idempotency and duplicate-event protection.
- Store provider references, not raw card details.
- Keep an auditable transaction history.
- Handle failed, delayed, reversed and refunded payments.
- Support cancellation and plan changes.
- Provide clear renewal and payment-failure notifications.
- Reconcile provider transactions with internal records.
- Keep subscription entitlements independent of a specific gateway.

Do not store card numbers, CVVs or other prohibited payment credentials in EME databases.

---

## 6. Proposed technical architecture

### 6.1 Technology direction

| Layer | Proposed technology | Notes |
|---|---|---|
| Frontend | React + Vite | Separate product frontends |
| Styling | Tailwind CSS | Responsive design and shared design tokens |
| Backend | Node.js + Express | REST API, modular monolith initially |
| Database | MongoDB Atlas | Multi-tenant application data |
| ODM | Mongoose | Schema validation and models |
| Authentication | Secure sessions or short-lived JWT access tokens with refresh strategy | Final design must address revocation and secure storage |
| PDF generation | PDFKit or Puppeteer | Select based on layout and operational requirements |
| File storage | S3-compatible object storage or Cloudinary | Private documents need controlled access |
| Payments | PayFast, then Paystack | Provider adapters behind internal billing service |
| Email | Transactional email provider | Verify deliverability and POPIA considerations |
| Monitoring | Structured logs and error monitoring | Avoid logging secrets or sensitive data |
| Source control | GitHub | Branching, pull requests and release history |
| Deployment | Managed application hosting | Separate development, staging and production |

Technology choices are provisional. Confirm costs, regional availability, service terms, data location and operational fit before selecting providers.

### 6.2 Architecture approach

Start with a **modular monolith**, not microservices.

- QuoteFlow and StockFlow have separate user-facing applications.
- Shared backend modules provide identity, tenant management, billing and common functionality.
- Product-specific business logic remains separated into modules.
- Deployments can initially be simple and consolidated.
- Split services only when scale, team structure or operational needs justify it.

### 6.3 Conceptual architecture

```text
EME WEBSITE / SOFTWARE DIRECTORY
              |
       Product frontends
         /          \
   QuoteFlow      StockFlow
         \          /
          EME SaaS API
                |
   +------------+-------------+
   |            |             |
 Identity    Billing      Product modules
 & Tenants   & Payments   QuoteFlow / StockFlow
   |            |             |
   +------------+-------------+
                |
           MongoDB Atlas
                |
    External integrations
   PayFast / Paystack / Email
   Object storage / Other APIs
```

### 6.4 Proposed repository structure

The exact structure may change after technical discovery. A monorepo is the preferred starting point.

```text
eme-saas/
├── apps/
│   ├── quoteflow/
│   │   └── client/
│   └── stockflow/
│       └── client/
│
├── services/
│   └── api/
│       ├── src/
│       │   ├── config/
│       │   ├── middleware/
│       │   ├── modules/
│       │   │   ├── auth/
│       │   │   ├── tenants/
│       │   │   ├── memberships/
│       │   │   ├── billing/
│       │   │   ├── notifications/
│       │   │   ├── quoteflow/
│       │   │   └── stockflow/
│       │   ├── shared/
│       │   └── app.js
│       └── tests/
│
├── packages/
│   ├── shared-ui/
│   ├── shared-types/
│   ├── shared-validation/
│   ├── api-client/
│   └── shared-config/
│
├── docs/
│   ├── architecture/
│   ├── decisions/
│   ├── api/
│   ├── security/
│   ├── products/
│   └── operations/
│
├── infrastructure/
│   ├── deployment/
│   └── scripts/
│
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

Never commit `.env` files, API keys, private certificates, database credentials or production secrets.

---

## 7. Data architecture and tenant isolation

A tenant represents a business or organisation using an EME product. A user may belong to more than one tenant, and a tenant may have multiple users.

### Shared data collections

| Collection | Purpose |
|---|---|
| `users` | User identity and authentication data |
| `tenants` | Business/organisation profiles |
| `memberships` | User-to-tenant relationships and roles |
| `plans` | Product plan definitions and entitlements |
| `subscriptions` | Subscription lifecycle and provider references |
| `paymentTransactions` | Payment and refund records |
| `webhookEvents` | Processed provider event IDs and status |
| `auditLogs` | Important security and business events |
| `notifications` | Notification delivery and status |

### QuoteFlow collections

- `customers`
- `catalogueItems`
- `quotations`
- `quotationItems`
- `invoices`
- `invoiceItems`
- `payments`
- `documentSequences`

### StockFlow collections

- `inventoryProducts`
- `categories`
- `suppliers`
- `stockLocations`
- `stockMovements`
- `purchaseOrders`
- `purchaseOrderItems`
- `stockAdjustments`

### Mandatory data rules

1. Every tenant-owned record must contain a tenant identifier.
2. Every API request must authenticate the user and authorise their membership and role.
3. Never trust a tenant ID supplied by the browser without checking membership.
4. Apply tenant scoping to reads, writes, updates, deletes, exports and background jobs.
5. Test for cross-tenant access in automated tests.
6. Use database indexes that support tenant-scoped queries.
7. Preserve historical invoice and quotation line-item snapshots.
8. Use transactions for related financial and inventory operations where supported.
9. Keep stock movement records traceable; do not silently overwrite stock history.
10. Define retention, export, correction and deletion processes.

For financial and inventory records, define how corrections, reversals and cancellations are recorded. Avoid destructive edits that erase the audit history.

---

## 8. Security, privacy and compliance

Security and privacy are release requirements, not optional future enhancements.

### Minimum security controls

- HTTPS in all deployed environments.
- Strong password hashing using a recognised password-hashing algorithm.
- Secure session or token handling.
- Role-based permissions.
- Server-side validation.
- Rate limiting and abuse protection.
- Protection against common web application vulnerabilities.
- Secure CORS and cookie configuration.
- Secrets held in environment variables or a secrets manager.
- Dependency updates and vulnerability checks.
- Database backups and recovery tests.
- Structured audit logs.
- Secure private document access.
- Tested tenant isolation.
- Error messages that do not disclose secrets or internal details.

### POPIA and data governance

Before public launch, EME must prepare and review:

- Privacy notice and privacy policy.
- Terms of service.
- Data processing and retention practices.
- Data subject access/correction/deletion request procedures.
- Operator agreements where third parties process personal information.
- Breach and incident response procedure.
- Appropriate access controls and safeguards.
- Cross-border processing assessment where relevant.

### South African tax and document considerations

QuoteFlow should support configurable business and VAT details. Tax invoice templates, VAT calculations, document numbering and record-keeping must be reviewed against current SARS requirements before EME advertises tax compliance.

Do not present QuoteFlow as a complete accounting or tax filing system unless that capability is separately developed and properly validated.

TenderReady, ContractsZAR Pro and other future products may touch legal or regulatory matters. Use appropriately reviewed content and clearly communicate product limitations.

---

## 9. Development roadmap

The initial roadmap is a planning baseline. Actual dates should be set after repository setup, technical discovery and confirmation of founder availability.

| Stage | Focus | Main deliverable |
|---|---|---|
| 0 | Planning and repository setup | Approved technical blueprint and clean Git repository |
| 1 | Shared foundation | Authentication, tenants, memberships and basic permissions |
| 2 | QuoteFlow MVP | Customers, catalogue, quotes, invoices, PDFs and payment records |
| 3 | QuoteFlow beta | Pilot users, fixes, subscription testing and public launch |
| 4 | StockFlow foundation | Products, suppliers, locations and stock movements |
| 5 | StockFlow MVP | Alerts, reports, adjustments and subscription access |
| 6 | Product integration | Confirmed sales-to-stock workflows and combined bundle |
| 7 | Portfolio expansion | Review the remaining ten concepts and prioritise using evidence |

**Current progress:** Stage 1 is partially implemented. Stage 2 is in progress: customer and catalogue management, catalogue-linked quotation lines and draft editing, accepted-quotation invoice conversion, manual invoice payments, authenticated PDFs and an internal subscription-billing MVP are implemented. The billing MVP provides 14-day trials, 7-day grace handling, Admin-managed subscription/payment records and an unpublished draft plan catalog. Prices and quotas remain unapproved and unenforced; live gateway charges, password recovery, public sharing and production readiness remain open. Existing workspaces require an explicitly approved, dry-run-reviewed trial backfill.

### Indicative six-month sequence

- **Month 1:** Repository, architecture, authentication, tenant model and shared business profile.
- **Month 2:** QuoteFlow quotation, invoice, PDF and dashboard workflows.
- **Month 3:** QuoteFlow pilot, billing tests, onboarding and launch.
- **Month 4:** StockFlow product catalogue, suppliers and stock movement ledger.
- **Month 5:** StockFlow alerts, reporting, permissions and integration work.
- **Month 6:** StockFlow pilot and launch, bundle testing and portfolio review.

This schedule assumes consistent founder development time. Quality, security and customer validation take priority over meeting an arbitrary date.

---

## 10. Launch and customer acquisition

### Initial customer segments

**QuoteFlow:**
- Contractors and tradespeople.
- Freelancers and consultants.
- Graphic design and printing businesses.
- Cleaning and maintenance companies.
- Small agencies.
- Service providers and independent suppliers.

**StockFlow:**
- Independent retailers.
- Beauty and cosmetics product sellers.
- Clothing businesses.
- Hardware and building-material suppliers.
- Small wholesalers and distributors.
- Other businesses holding physical inventory.

### Launch sequence

1. Conduct customer interviews and observe current workflows.
2. Recruit a small pilot group for each product.
3. Test the MVP with real business records, using appropriate safeguards.
4. Collect feedback and prioritise recurring problems.
5. Test payment, subscription cancellation and recovery workflows.
6. Publish product landing pages, pricing and help content.
7. Launch publicly once release criteria are met.
8. Build referral and partner channels.
9. Review customer acquisition and retention monthly.

Potential channels include EME's existing business network, the EME website, demonstrations, educational content, referrals, business consultants, bookkeepers and local business associations.

### Website information architecture

```text
eme4you.co.za/software/
├── quoteflow/
│   ├── features/
│   ├── pricing/
│   ├── help/
│   └── register/
├── stockflow/
│   ├── features/
│   ├── pricing/
│   ├── help/
│   └── register/
├── compare/
└── support/
```

Product domains and subdomains are to be confirmed. Do not assume a domain is available until checked.

---

## 11. Commercial model and financial measures

### Revenue streams

- Monthly subscriptions.
- Discounted annual subscriptions.
- Paid premium features and add-ons.
- Enterprise plans.
- Optional setup and onboarding.
- Data migration and custom integrations, where commercially viable.

### Proposed portfolio pricing baseline

| Product | Free | Starter | Professional | Business |
|---|---:|---:|---:|---:|
| QuoteFlow | R0 | R99 | R199 | R399 |
| StockFlow | R0 | R149 | R299 | R499 |

All prices are proposed ZAR monthly prices and must be validated. State clearly whether published prices include or exclude VAT, as applicable.

### Metrics to monitor

- Monthly recurring revenue (MRR).
- Annual recurring revenue (ARR).
- Number of active paying tenants.
- Average revenue per paying tenant.
- Free-to-paid conversion.
- Monthly customer churn.
- Customer acquisition cost.
- Customer lifetime value, once enough data exists.
- Gross margin.
- Payment failure and recovery rates.
- Product usage and feature adoption.
- Support volume and response times.
- Application availability and error rates.

### Illustrative revenue scenarios

At an assumed average subscription revenue of R200 per paying customer:

| Paying customers | Illustrative MRR |
|---:|---:|
| 100 | R20,000 |
| 250 | R50,000 |
| 500 | R100,000 |
| 1,000 | R200,000 |

These are arithmetic scenarios, not forecasts or guarantees. They exclude churn, discounts, taxes, gateway fees, hosting, support, marketing and other operating costs.

---

## 12. Environments, source control and release management

Maintain distinct environments:

- **Development:** Local founder development and automated tests.
- **Staging:** Production-like testing with sandbox payment credentials and non-production data.
- **Production:** Live customer accounts and live payment credentials.

### Git practices

- Use Git from the first day.
- Commit small, understandable changes.
- Use feature branches for substantial work.
- Keep the main branch deployable.
- Review changes before merging.
- Tag releases.
- Keep a changelog.
- Never commit secrets or real customer data.

### AI-assisted development rules

AI coding tools should be given the relevant project instructions and current files before making changes.

1. Inspect the existing structure before proposing edits.
2. Do not replace complete files unless explicitly required and the existing behaviour has been understood.
3. Preserve working functionality.
4. Explain which files will be created or changed.
5. Implement in small, testable steps.
6. Include validation and error handling.
7. Run relevant tests after changes.
8. Update this README and related documentation when architecture or product decisions change.
9. Do not claim code has been tested unless the tests were actually run.
10. Do not insert real credentials, secrets or customer data into prompts or source code.

---

## 13. Testing and release criteria

A product is not ready for public release simply because its main screens work.

### Required testing areas

- Registration, login and password recovery.
- Tenant membership and role permissions.
- Cross-tenant data access prevention.
- Form validation and error handling.
- Document calculations and PDF output.
- VAT configuration and rounding tests.
- Payment success, failure, duplicate and delayed webhook events.
- Subscription activation, renewal, cancellation and suspension.
- Stock receiving, issuing, adjustment and reversal.
- Concurrent stock changes.
- Backups and restore procedures.
- Responsive layouts on desktop and mobile browsers.
- Accessibility basics.
- Performance under expected initial usage.

### QuoteFlow release gate

- A business can register and configure its profile.
- A user can create a customer and catalogue item.
- A user can create, edit, issue and download a quotation.
- A quotation can be converted to an invoice without losing historical line-item information.
- Payments can be recorded accurately.
- Documents are accessible only to authorised users.
- Subscription entitlements are enforced server-side.
- Payment notifications are verified and safely processed.
- Critical workflows pass tests.

### StockFlow release gate

- A business can create products, suppliers and stock locations.
- Opening stock can be recorded.
- Stock receiving, issuing and adjustments create traceable movements.
- Current stock balances remain consistent.
- Low-stock thresholds work.
- Reports reconcile with movement records.
- Concurrent operations do not silently lose stock changes.
- Tenant isolation and subscription entitlements pass tests.

---

## 14. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Building too many products at once | Keep QuoteFlow and StockFlow as the only initial product commitments |
| Weak customer demand | Conduct interviews and pilots before expanding scope |
| Scope creep | Separate MVP requirements from later enhancements |
| Founder capacity constraints | Work in small milestones and maintain realistic timelines |
| Payment integration problems | Use provider sandboxes and test webhook edge cases |
| Data leakage between businesses | Tenant isolation, authorisation middleware and automated security tests |
| Incorrect financial or stock records | Immutable history, validation, reconciliation and audit logs |
| High hosting or support costs | Monitor unit economics and enforce fair-use limits |
| Customer churn | Measure usage, collect feedback and improve onboarding |
| Regulatory changes | Review relevant South African requirements periodically |
| Vendor dependency | Keep provider integrations modular and maintain export/backup processes |

---

## 15. Decisions register

Use this section to record decisions so future development does not rely on assumptions.

| Decision | Current position | Status |
|---|---|---|
| Parent company | Established Media And Enterprises | Confirmed |
| Software division | EME Software | Working identity |
| Initial market | South Africa | Confirmed |
| Development model | Founder-led with AI assistance | Confirmed |
| Initial products | QuoteFlow and StockFlow | Confirmed |
| Product sequence | QuoteFlow first, StockFlow second | Confirmed |
| Technical direction | MERN stack | Proposed |
| Architecture | Modular monolith with separate product frontends | Proposed |
| Repository | Monorepo | Proposed |
| Database | MongoDB Atlas | Proposed |
| First payment gateway | PayFast | Proposed |
| Second payment gateway | Paystack | Proposed |
| Bundle | Business Essentials at R399/month | Pricing hypothesis |
| Production hosting | To be selected | Open |
| Email provider | To be selected | Open |
| Object storage | To be selected | Open |
| Authentication/session design | To be finalised | Open |
| Domain strategy | To be checked and confirmed | Open |
| Legal and tax document review | Required before relevant claims/launch | Open |

When a decision changes, update this table and add the reason and date in `docs/decisions/`.

---

## 16. Immediate next steps — QuoteFlow pilot

The repository and core authentication/tenant model now exist. Continue toward the QuoteFlow pilot in this order:

- [x] Complete quotation draft editing and customer/catalogue maintenance in the UI.
- [ ] Add business-profile settings and reviewed document branding.
- [ ] Define a safe pilot password-recovery delivery method and configure transactional email.
- [ ] Define pilot entitlements and fair-use limits; do not enable live subscription charges.
- [ ] Add secure, revocable document-share links if pilot customer workflows require them.
- [ ] Validate PDF templates and financial/tax wording with appropriate professional review.
- [ ] Run the complete integration suite and tenant-isolation checks.
- [ ] Prepare staging, backups, support and pilot onboarding before inviting customers.

PayFast recurring billing, production deployment and StockFlow remain later milestones; do not represent them as complete.

---

## 17. How to maintain this README

This file must evolve with the project.

Update it whenever:

- A product is added, paused or removed.
- Product scope or pricing changes.
- Architecture or technology choices change.
- A shared service is introduced.
- A major security or compliance decision is made.
- A milestone is completed.
- Customer research changes our assumptions.
- A feature is deferred or removed.

For detailed material, create separate documents under `docs/` and link them here rather than allowing this README to become an unmanageable technical manual.

### Suggested documentation files

```text
docs/
├── architecture/
│   ├── system-architecture.md
│   ├── database-design.md
│   └── api-design.md
├── decisions/
│   └── architecture-decision-records.md
├── products/
│   ├── quoteflow-specification.md
│   ├── stockflow-specification.md
│   └── portfolio-opportunities.md
├── security/
│   ├── security-baseline.md
│   └── privacy-and-data-governance.md
└── operations/
    ├── deployment-guide.md
    ├── backup-and-recovery.md
    └── release-checklist.md
```

---

## 18. Closing statement

EME Software is intended to become a long-term software asset of Established Media And Enterprises.

The initial focus is deliberately narrow: establish a reusable foundation, launch QuoteFlow, launch StockFlow, validate the business model and then expand the portfolio based on evidence.

The long-term opportunity is a connected collection of practical SaaS products serving South African businesses and individuals.

**Established Media And Enterprises — Everything Made Easier.**
