# EME SaaS --- Database Design

**Parent company:** Established Media And Enterprises (EME)\
**Software division:** EME Software\
**Document status:** Living design; QuoteFlow billing collections and workflows are implemented\
**Version:** 0.1.0\
**Last reviewed:** 3 December 2026\
**Database direction:** MongoDB Atlas + Mongoose\
**Related document:**
[`system-architecture.md`](./system-architecture.md)\
**Portfolio source of truth:** [`README.md`](../README.md)

------------------------------------------------------------------------

## 1. Purpose

This document defines the proposed MongoDB data model for EME SaaS Core
and the first two products:

-   **EME QuoteFlow:** customers, catalogue items, quotations, invoices,
    payments and document sequences.
-   **EME StockFlow:** products, categories, suppliers, locations, stock
    movements, adjustments and purchase orders.

The design supports a multi-tenant SaaS platform: one user can belong to
multiple businesses, and one business can have multiple users. Each
business is represented by a tenant.

This is a logical design, not a completed database implementation.
Collection names, fields, indexes and validation rules must be reviewed
before writing Mongoose models.

------------------------------------------------------------------------

## 2. Design principles

1.  Tenant-owned records must contain `tenantId`.
2.  All tenant-scoped queries must include the authorised tenant ID.
3.  A browser-supplied tenant ID is never proof of membership.
4.  Use ObjectId references for relationships where records are
    independently managed.
5.  Embed small, bounded snapshots where preserving historical values is
    important.
6.  Use integer minor units for money, together with a currency code.
7.  Use explicit status values and validate state transitions in
    services.
8.  Preserve financial and inventory history; use reversals and
    adjustments instead of destructive edits.
9.  Use indexes that support real query patterns and enforce uniqueness.
10. Add schema validation, API validation and automated tenant-isolation
    tests.
11. Use transactions for multi-document financial/inventory operations
    where MongoDB deployment supports them.
12. Avoid storing data that EME does not need.

------------------------------------------------------------------------

## 3. Data ownership and tenant boundaries

### Core relationship

``` text
USER
  |
  | many-to-many through
  v
MEMBERSHIP ---------------- TENANT
                                |
                                +---- Subscription(s)
                                +---- Customers
                                +---- Quotations
                                +---- Invoices
                                +---- Inventory products
                                +---- Suppliers
                                +---- Stock locations
                                +---- Stock movements
```

### Ownership categories

  -----------------------------------------------------------------------
  Data                    Tenant-scoped?          Notes
  ----------------------- ----------------------- -----------------------
  User login identity     No                      A user may belong to
                                                  multiple tenants

  Tenant/business profile Yes (tenant itself)     One record per business
                                                  account

  Membership              Yes                     Links a user to a
                                                  tenant

  Product plan catalogue  Usually no              EME-managed definitions

  Subscription            Yes                     Belongs to a tenant and
                                                  product

  Payment transaction     Yes                     Tenant billing/payment
                                                  history

  Customer                Yes                     Customer records are
                                                  private to a tenant

  Quotation/invoice       Yes                     Private financial
                                                  documents

  Inventory product       Yes                     A tenant's stock
                                                  catalogue

  Stock location/movement Yes                     Private stock records

  Audit event             Usually yes             Some platform-level
                                                  events may have no
                                                  tenant
  -----------------------------------------------------------------------

Every query for a tenant-owned resource must filter by both resource
identity and tenant identity, for example:

``` js
Quotation.findOne({
  _id: quotationId,
  tenantId: authorisedTenantId
});
```

Do not use `findById(quotationId)` alone for tenant-owned records in
request handlers.

------------------------------------------------------------------------

## 4. Common field conventions

### Standard timestamps

Most collections should include:

``` js
{
  createdAt: Date,
  updatedAt: Date
}
```

Enable Mongoose timestamps where appropriate. Append-only event
collections may use `occurredAt` and `createdAt` instead of a mutable
`updatedAt`.

### Tenant ownership

Tenant-owned documents should include:

``` js
{
  tenantId: ObjectId
}
```

For particularly sensitive records, include `createdBy` and, where
relevant, `updatedBy` as user ObjectId references.

### Money representation

Recommended representation:

``` js
{
  amountMinor: 125000, // R1,250.00
  currency: "ZAR"
}
```

Rules: - `amountMinor` is an integer. - `currency` is an ISO 4217
code. - Do not store money as an imprecise JavaScript floating-point
value. - Define rounding and tax calculation rules centrally. - Preserve
the values applied to an issued document.

For quantity and unit pricing, define allowed decimal precision by
product/service type. Do not assume all inventory is measured in whole
units.

### Soft deletion and archival

Do not apply a universal soft-delete field to every collection. Decide
per entity: - Draft customer/catalogue records may be archived. - Issued
invoices and posted stock movements must not be destructively deleted. -
User accounts may be deactivated. - Personal information
deletion/anonymisation must follow a reviewed retention and legal
process.

### ObjectId references

Use ObjectId references for relationships that need independent
lifecycle, access control or querying. Do not populate every reference
automatically; select only required fields.

------------------------------------------------------------------------

## 5. Shared SaaS Core collections

### 5.1 `users`

Stores login identity and account-level profile data. It is not owned by
a tenant.

  ------------------------------------------------------------------------------------
  Field               Type                          Required Notes
  ------------------- ---------------- --------------------- -------------------------
  `_id`               ObjectId                           Yes Primary key

  `email`             String                             Yes Normalised lowercase;
                                                             unique

  `emailVerifiedAt`   Date/null                           No Verification timestamp

  `passwordHash`      String                     Conditional Store only a recognised
                                                             password hash

  `displayName`       String                             Yes User-facing name

  `phone`             String/null                         No Store only if needed

  `status`            String                             Yes `active`,
                                                             `pending_verification`,
                                                             `suspended`, `closed`

  `lastLoginAt`       Date/null                           No Security/support

  `createdAt`         Date                               Yes Timestamp

  `updatedAt`         Date                               Yes Timestamp
  ------------------------------------------------------------------------------------

**Indexes** - Unique: `{ email: 1 }` - Optional:
`{ status: 1, createdAt: -1 }`

Email uniqueness policy must be consistent. If case-insensitive email
collation is used, configure it consistently for both index and queries.

Never store plaintext passwords or password-reset tokens.

### 5.2 `tenants`

Represents a business/organisation account.

  -------------------------------------------------------------------------------------
  Field                  Type                          Required Notes
  ---------------------- ---------------- --------------------- -----------------------
  `_id`                  ObjectId                           Yes Tenant ID

  `name`                 String                             Yes Trading/business name

  `legalName`            String/null                         No Registered name, if
                                                                supplied

  `registrationNumber`   String/null                         No CIPC or other
                                                                registration
                                                                identifier, if needed

  `vatNumber`            String/null                         No Optional; validate
                                                                format and status
                                                                separately

  `email`                String/null                         No Business contact

  `phone`                String/null                         No Business contact

  `website`              String/null                         No Business website

  `address`              Object                              No Structured business
                                                                address

  `logoFileId`           ObjectId/null                       No Private file metadata
                                                                reference

  `currency`             String                             Yes Default `ZAR` for new
                                                                SA tenants

  `timezone`             String                             Yes Default
                                                                `Africa/Johannesburg`

  `status`               String                             Yes `active`, `suspended`,
                                                                `closed`

  `createdBy`            ObjectId                           Yes Creator user

  `createdAt` /          Date                               Yes Timestamps
  `updatedAt`                                                   
  -------------------------------------------------------------------------------------

Example address:

``` js
{
  line1: "12 Example Street",
  line2: null,
  suburb: "Example",
  city: "Johannesburg",
  province: "Gauteng",
  postalCode: "2000",
  countryCode: "ZA"
}
```

**Indexes** - `{ status: 1, createdAt: -1 }` - Registration/VAT
identifiers should not be globally unique unless a verified business
rule requires it. A business may operate multiple product accounts or
trading names.

### 5.3 `memberships`

Links users to tenants.

  ------------------------------------------------------------------------
  Field            Type                          Required Notes
  ---------------- ---------------- --------------------- ----------------
  `_id`            ObjectId                           Yes Primary key

  `tenantId`       ObjectId                           Yes Tenant

  `userId`         ObjectId                           Yes User

  `role`           String                             Yes `owner`,
                                                          `admin`,
                                                          `manager`,
                                                          `staff`,
                                                          `viewer`

  `permissions`    String\[\]                          No Optional
                                                          overrides;
                                                          define policy
                                                          before use

  `status`         String                             Yes `invited`,
                                                          `active`,
                                                          `suspended`,
                                                          `removed`

  `invitedBy`      ObjectId/null                       No Inviter

  `joinedAt`       Date/null                           No Acceptance
                                                          timestamp

  `createdAt` /    Date                               Yes Timestamps
  `updatedAt`                                             
  ------------------------------------------------------------------------

**Indexes** - Unique: `{ tenantId: 1, userId: 1 }` -
`{ userId: 1, status: 1 }` - `{ tenantId: 1, status: 1, role: 1 }`

A role must be checked on the server. Do not accept a role or
permissions list from an ordinary user update request.

### 5.4 `plans`

EME-managed product plan definitions.

  ----------------------------------------------------------------------------
  Field               Type                          Required Notes
  ------------------- ---------------- --------------------- -----------------
  `_id`               ObjectId                           Yes Primary key

  `productCode`       String                             Yes `quoteflow`,
                                                             `stockflow`, or
                                                             bundle code

  `code`              String                             Yes `free`,
                                                             `starter`,
                                                             `professional`,
                                                             `business`

  `name`              String                             Yes Display name

  `billingInterval`   String                             Yes `month`, `year`,
                                                             or `none`

  `priceMinor`        Number                             Yes Integer minor
                                                             units

  `currency`          String                             Yes `ZAR` initially

  `entitlements`      Object                             Yes Feature
                                                             limits/flags

  `isPublic`          Boolean                            Yes Available for
                                                             sign-up

  `status`            String                             Yes `draft`,
                                                             `active`, or
                                                             `retired`

  `isPublic`          Boolean                            Yes Customer-facing
                                                             plan visibility

  `version`           Number                             Yes Plan definition
                                                             version

  `createdAt` /       Date                               Yes Timestamps
  `updatedAt`                                                
  ----------------------------------------------------------------------------

**Indexes** - Unique:
`{ productCode: 1, code: 1, billingInterval: 1, version: 1 }` -
`{ productCode: 1, isPublic: 1, status: 1 }`

Do not overwrite historical plan terms when prices or limits change.
Create a new plan version or preserve a subscription snapshot.

### 5.5 `subscriptions`

One record per tenant/product subscription lifecycle. Define whether
multiple concurrent subscriptions for the same product are allowed; the
initial proposal is one current subscription per tenant/product, with
historical records retained.

  -----------------------------------------------------------------------------------
  Field                       Type                          Required Notes
  --------------------------- ---------------- --------------------- ----------------
  `_id`                       ObjectId                           Yes Primary key

  `tenantId`                  ObjectId                           Yes Tenant

  `productCode`               String                             Yes Product
                                                                     identifier

  `planId`                    ObjectId                           Yes Plan reference

  `planSnapshot`              Object                             Yes Name, price,
                                                                     currency,
                                                                     interval and
                                                                     entitlement
                                                                     snapshot

  `status`                    String                             Yes Subscription
                                                                     lifecycle status:
                                                                     `pending`,
                                                                     `trialing`,
                                                                     `active`,
                                                                     `past_due`,
                                                                     `grace_period`,
                                                                     `suspended`,
                                                                     `cancelled`,
                                                                     `expired`

  `provider`                  String/null                         No `payfast`,
                                                                     `paystack`, etc.

  `providerCustomerRef`       String/null                         No Provider
                                                                     reference

  `providerSubscriptionRef`   String/null                         No Provider
                                                                     recurring
                                                                     reference

  `currentPeriodStart`        Date/null                           No Current paid
                                                                     period

  `currentPeriodEnd`          Date/null                           No Current paid
                                                                     period end

  `trialEndsAt`               Date/null                           No If trial offered

  `cancelAtPeriodEnd`         Boolean                            Yes Default false

  `cancelledAt`               Date/null                           No Cancellation
                                                                     timestamp

  `graceEndsAt`               Date/null                           No Grace policy

  `isCurrent`                 Boolean                            Yes One current
                                                                     record per
                                                                     tenant/product

  `createdBy` /               ObjectId/null                       No EME Admin or
  `updatedBy`                                                    system actor

  `createdAt` / `updatedAt`   Date                               Yes Timestamps
  -----------------------------------------------------------------------------------

**Indexes** - `{ tenantId: 1, productCode: 1, status: 1 }` -
`{ provider: 1, providerSubscriptionRef: 1 }` with appropriate
sparse/partial uniqueness if supported. -
`{ status: 1, currentPeriodEnd: 1 }`

The implemented service enforces one current subscription per tenant and
product with the partial unique index
`{ tenantId: 1, productCode: 1 }` where `isCurrent: true`. Trial start
and end dates are stored on the subscription; effective `past_due` and
access-paused states are derived from trial/grace timestamps.

### 5.6 `paymentTransactions`

Stores payment attempts and outcomes for subscriptions and future
customer payments where appropriate. Do not mix tenant subscription
payments with QuoteFlow customer invoice payments without a clear
transaction purpose/type.

  ------------------------------------------------------------------------------
  Field                 Type                          Required Notes
  --------------------- ---------------- --------------------- -----------------
  `_id`                 ObjectId                           Yes Primary key

  `tenantId`            ObjectId                           Yes Tenant

  `subscriptionId`      ObjectId/null                       No Related
                                                               subscription

  `purpose`             String                             Yes `subscription`,
                                                               `addon`, etc.

  `provider`            String                             Yes Gateway

  `providerReference`   String/null                         No Gateway
                                                               transaction
                                                               reference

  `amountMinor`         Number                             Yes Integer

  `currency`            String                             Yes Currency

  `status`              String                             Yes `created`,
                                                               `pending`,
                                                               `succeeded`,
                                                               `failed`,
                                                               `refunded`,
                                                               `reversed`

  `idempotencyKey`      String/null                         No Internal request
                                                               idempotency

  `recordedBy`          ObjectId                            Yes Admin account
                                                               that recorded
                                                               the receipt

  `notes`               String/null                         No Manual record
                                                               context

  `paidAt`              Date/null                           No Verified paid
                                                               time

  `failureCode`         String/null                         No Safe provider
                                                               code

  `metadata`            Object                              No Allowlisted,
                                                               non-sensitive
                                                               metadata

  `createdAt` /         Date                               Yes Timestamps
  `updatedAt`                                                  
  ------------------------------------------------------------------------------

**Indexes** - `{ tenantId: 1, createdAt: -1 }` - Unique/partial:
`{ provider: 1, providerReference: 1 }` - Unique/partial:
`{ tenantId: 1, idempotencyKey: 1 }`

Never store card number, CVV, PIN or other raw card credentials.

### 5.6.1 Current QuoteFlow billing rollout

- New workspaces receive a 14-day QuoteFlow trial in the registration
  transaction. Existing workspaces without a subscription remain
  grandfathered and API-enabled until an approved backfill is applied.
- Trial access continues through a 7-day grace period. Tenant API access
  is paused after the grace period; the read-only tenant billing endpoint
  remains available.
- The current plan catalog includes the trial plan and draft monthly
  Free, Starter, Professional and Business plans. Proposed prices are
  internal only, paid plans are unpublished, and unapproved quotas are
  not enforced.
- EME Admins may set a paid subscription to past due or suspended and
  record manually received subscription payments. Recording a payment
  activates/renews the subscription transactionally and appends a
  separate subscription payment transaction. QuoteFlow customer invoice
  payments remain in their own collection and workflow.
- No subscription checkout, gateway charge, recurring charge or webhook
  is enabled. PayFast/Paystack remain future integrations.
- `seed:billing-plans` and `backfill:tenant-trials` default to dry-run.
  The backfill requires both a confirmed target count and fingerprint
  before writing, and is never run automatically against production.

### 5.7 `webhookEvents`

Provides idempotent provider event processing.

  ----------------------------------------------------------------------------
  Field                Type                          Required Notes
  -------------------- ---------------- --------------------- ----------------
  `_id`                ObjectId                           Yes Primary key

  `provider`           String                             Yes Provider

  `providerEventId`    String                             Yes Provider event
                                                              ID

  `eventType`          String                             Yes Provider event
                                                              type

  `status`             String                             Yes `received`,
                                                              `processing`,
                                                              `processed`,
                                                              `failed`,
                                                              `ignored`

  `receivedAt`         Date                               Yes Timestamp

  `processedAt`        Date/null                           No Completion

  `attempts`           Number                             Yes Retry count

  `payloadReference`   String/null                         No Secure reference
                                                              if payload
                                                              retained

  `errorCode`          String/null                         No Sanitised error

  `createdAt` /        Date                               Yes Timestamps
  `updatedAt`                                                 
  ----------------------------------------------------------------------------

**Indexes** - Unique: `{ provider: 1, providerEventId: 1 }` -
`{ status: 1, receivedAt: 1 }`

Avoid storing full webhook payloads indefinitely. If retention is
needed, redact sensitive fields and apply access/retention controls.

### 5.8 `auditLogs`

Append-only record of important user, business and security events.

  -------------------------------------------------------------------------------------
  Field            Type                                Required Notes
  ---------------- ---------------------- --------------------- -----------------------
  `_id`            ObjectId                                 Yes Primary key

  `tenantId`       ObjectId/null                             No Null for platform-level
                                                                event

  `actorUserId`    ObjectId/null                             No User or system actor

  `action`         String                                   Yes e.g. `quotation.sent`

  `entityType`     String                                   Yes e.g. `quotation`

  `entityId`       ObjectId/string/null                      No Affected record

  `requestId`      String/null                               No Request correlation

  `ipHash`         String/null                               No Only if justified;
                                                                avoid retaining raw IP
                                                                unnecessarily

  `details`        Object                                    No Allowlisted metadata,
                                                                no secrets

  `occurredAt`     Date                                     Yes Event timestamp
  -------------------------------------------------------------------------------------

**Indexes** - `{ tenantId: 1, occurredAt: -1 }` - `{ occurredAt: -1 }` -
`{ entityType: 1, entityId: 1, occurredAt: -1 }` -
`{ actorUserId: 1, occurredAt: -1 }`

Application roles should not expose arbitrary update/delete operations
for audit records.

### 5.9 `notifications`

  -----------------------------------------------------------------------------
  Field                 Type                          Required Notes
  --------------------- ---------------- --------------------- ----------------
  `_id`                 ObjectId                           Yes Primary key

  `tenantId`            ObjectId/null                       No Tenant context

  `userId`              ObjectId                   Conditional Recipient

  `channel`             String                             Yes `email`,
                                                               `in_app`, future
                                                               `whatsapp`

  `templateCode`        String                             Yes Versioned
                                                               template
                                                               identifier

  `destinationMasked`   String/null                         No Masked
                                                               destination for
                                                               support

  `status`              String                             Yes `queued`,
                                                               `sent`,
                                                               `failed`,
                                                               `cancelled`

  `attempts`            Number                             Yes Retry count

  `providerReference`   String/null                         No Provider message
                                                               ID

  `sentAt`              Date/null                           No Timestamp

  `createdAt` /         Date                               Yes Timestamps
  `updatedAt`                                                  
  -----------------------------------------------------------------------------

**Indexes** - `{ tenantId: 1, createdAt: -1 }` -
`{ status: 1, createdAt: 1 }`

------------------------------------------------------------------------

## 6. QuoteFlow collections

### 6.1 `customers`

A tenant's customer/contact directory.

  Field                       Type            Required Notes
  --------------------------- ------------- ---------- ----------------------------
  `_id`                       ObjectId             Yes Primary key
  `tenantId`                  ObjectId             Yes Tenant owner
  `customerType`              String               Yes `individual`, `business`
  `displayName`               String               Yes Required
  `legalName`                 String/null           No Optional
  `email`                     String/null           No Contact
  `phone`                     String/null           No Contact
  `billingAddress`            Object/null           No Structured address
  `deliveryAddress`           Object/null           No Structured address
  `registrationNumber`        String/null           No Optional
  `vatNumber`                 String/null           No Optional
  `notes`                     String/null           No Restrict sensitive content
  `status`                    String               Yes `active`, `archived`
  `createdBy`                 ObjectId             Yes User
  `createdAt` / `updatedAt`   Date                 Yes Timestamps

**Indexes** - `{ tenantId: 1, status: 1, displayName: 1 }` -
`{ tenantId: 1, email: 1 }` - Optional text/search index only after
search requirements are confirmed.

Do not make customer email globally unique; a customer may be shared
across multiple EME tenants.

### 6.2 `catalogueItems`

Reusable products or services for quotations/invoices. This is not the
same collection as StockFlow inventory products.

  -----------------------------------------------------------------------------
  Field              Type                          Required Notes
  ------------------ ---------------- --------------------- -------------------
  `_id`              ObjectId                           Yes Primary key

  `tenantId`         ObjectId                           Yes Tenant

  `itemType`         String                             Yes `product`,
                                                            `service`

  `code`             String/null                         No Tenant-local
                                                            SKU/code

  `name`             String                             Yes Display name

  `description`      String/null                         No Default line
                                                            description

  `unit`             String/null                         No e.g. `each`,
                                                            `hour`, `day`

  `unitPriceMinor`   Number                             Yes Integer minor units

  `currency`         String                             Yes Default tenant
                                                            currency

  `taxCode`          String/null                         No Configurable tax
                                                            classification

  `taxRateBps`       Number/null                         No Basis points
                                                            snapshot/default,
                                                            if applicable

  `status`           String                             Yes `active`,
                                                            `archived`

  `createdAt` /      Date                               Yes Timestamps
  `updatedAt`                                               
  -----------------------------------------------------------------------------

**Indexes** - `{ tenantId: 1, status: 1, name: 1 }` - Unique partial:
`{ tenantId: 1, code: 1 }` when code exists.

### 6.3 `quotations`

Quotation header and current workflow state. Line items are stored in
`quotationItems` to support independent querying, but issued/sent
document snapshots must be immutable or versioned.

  -----------------------------------------------------------------------------
  Field                Type                          Required Notes
  -------------------- ---------------- --------------------- -----------------
  `_id`                ObjectId                           Yes Primary key

  `tenantId`           ObjectId                           Yes Tenant

  `customerId`         ObjectId                           Yes Customer
                                                              reference

  `quotationNumber`    String                             Yes Tenant-local
                                                              human-readable
                                                              number

  `sequenceNumber`     Number                             Yes Internal numeric
                                                              sequence

  `status`             String                             Yes `draft`, `sent`,
                                                              `accepted`,
                                                              `declined`,
                                                              `expired`,
                                                              `cancelled`

  `issueDate`          Date                               Yes Date-only
                                                              semantic

  `validUntil`         Date/null                           No Date-only
                                                              semantic

  `currency`           String                             Yes Currency snapshot

  `subtotalMinor`      Number                             Yes Integer

  `discountMinor`      Number                             Yes Integer

  `taxTotalMinor`      Number                             Yes Integer

  `totalMinor`         Number                             Yes Integer

  `customerSnapshot`   Object                             Yes Name and
                                                              address/contact
                                                              snapshot

  `businessSnapshot`   Object                             Yes Issuer details
                                                              snapshot

  `notes`              String/null                         No Customer-facing
                                                              notes

  `terms`              String/null                         No Terms snapshot

  `sentAt`             Date/null                           No Timestamp

  `acceptedAt`         Date/null                           No Timestamp

  `declinedAt`         Date/null                           No Timestamp

  `createdBy`          ObjectId                           Yes User

  `createdAt` /        Date                               Yes Timestamps
  `updatedAt`                                                 
  -----------------------------------------------------------------------------

**Indexes** - Unique: `{ tenantId: 1, quotationNumber: 1 }` -
`{ tenantId: 1, status: 1, issueDate: -1 }` -
`{ tenantId: 1, customerId: 1, issueDate: -1 }`

### 6.4 `quotationItems`

  ---------------------------------------------------------------------------
  Field               Type                          Required Notes
  ------------------- ---------------- --------------------- ----------------
  `_id`               ObjectId                           Yes Primary key

  `tenantId`          ObjectId                           Yes Tenant

  `quotationId`       ObjectId                           Yes Parent quotation

  `position`          Number                             Yes Display order

  `catalogueItemId`   ObjectId/null                       No Source item, if
                                                             selected

  `description`       String                             Yes Historical line
                                                             snapshot

  `quantity`          Decimal/Number                     Yes Positive;
                                                             precision rules
                                                             defined
                                                             centrally

  `unit`              String/null                         No Snapshot

  `unitPriceMinor`    Number                             Yes Integer

  `discountMinor`     Number                             Yes Integer

  `taxCode`           String/null                         No Snapshot

  `taxRateBps`        Number/null                         No Snapshot

  `taxAmountMinor`    Number                             Yes Integer

  `lineTotalMinor`    Number                             Yes Integer

  `createdAt` /       Date                               Yes Timestamps
  `updatedAt`                                                
  ---------------------------------------------------------------------------

**Indexes** - `{ tenantId: 1, quotationId: 1, position: 1 }` -
`{ tenantId: 1, catalogueItemId: 1 }`

After a quotation is sent, protect the exact line snapshot shown to the
customer. If revisions are required, implement quotation versioning or a
controlled amendment model.

### 6.5 `invoices`

  --------------------------------------------------------------------------------
  Field                Type                          Required Notes
  -------------------- ---------------- --------------------- --------------------
  `_id`                ObjectId                           Yes Primary key

  `tenantId`           ObjectId                           Yes Tenant

  `customerId`         ObjectId                           Yes Customer

  `quotationId`        ObjectId/null                       No Source quotation

  `invoiceNumber`      String                             Yes Tenant-local number

  `sequenceNumber`     Number                             Yes Internal sequence

  `status`             String                             Yes `draft`, `issued`,
                                                              `partially_paid`,
                                                              `paid`, `overdue`,
                                                              `void`

  `issueDate`          Date                               Yes Date-only semantic

  `dueDate`            Date/null                           No Date-only semantic

  `currency`           String                             Yes Currency snapshot

  `subtotalMinor`      Number                             Yes Integer

  `discountMinor`      Number                             Yes Integer

  `taxTotalMinor`      Number                             Yes Integer

  `totalMinor`         Number                             Yes Integer

  `amountPaidMinor`    Number                             Yes Derived/reconciled
                                                              integer

  `balanceDueMinor`    Number                             Yes Derived/reconciled
                                                              integer

  `customerSnapshot`   Object                             Yes Historical customer
                                                              details

  `businessSnapshot`   Object                             Yes Historical issuer
                                                              details

  `notes`              String/null                         No Notes

  `terms`              String/null                         No Terms snapshot

  `issuedAt`           Date/null                           No Timestamp

  `createdBy`          ObjectId                           Yes User

  `createdAt` /        Date                               Yes Timestamps
  `updatedAt`                                                 
  --------------------------------------------------------------------------------

**Indexes** - Unique: `{ tenantId: 1, invoiceNumber: 1 }` -
`{ tenantId: 1, status: 1, issueDate: -1 }` -
`{ tenantId: 1, customerId: 1, issueDate: -1 }` -
`{ tenantId: 1, dueDate: 1, status: 1 }`

An issued invoice should not be silently rewritten or deleted.
Corrections, credit notes, voids and write-offs require explicit rules
and audit history.

### 6.6 `invoiceItems`

Use the same snapshot principles and most of the fields in
`quotationItems`, with `invoiceId` as the parent reference.

**Indexes** - `{ tenantId: 1, invoiceId: 1, position: 1 }` -
`{ tenantId: 1, catalogueItemId: 1 }`

### 6.7 `payments` (customer invoice payments)

This collection records money a tenant receives from its customers
against QuoteFlow invoices. It is separate from `paymentTransactions`,
which primarily tracks the tenant paying EME for a SaaS subscription.

  Field                       Type              Required Notes
  --------------------------- --------------- ---------- --------------------------------
  `_id`                       ObjectId               Yes Primary key
  `tenantId`                  ObjectId               Yes Tenant
  `invoiceId`                 ObjectId               Yes Invoice
  `customerId`                ObjectId               Yes Customer
  `amountMinor`               Number                 Yes Positive integer
  `currency`                  String                 Yes Currency
  `paymentDate`               Date                   Yes Payment date/time
  `method`                    String                 Yes `cash`, `eft`, `card`, `other`
  `reference`                 String/null             No EFT/receipt reference
  `status`                    String                 Yes `recorded`, `reversed`
  `notes`                     String/null             No Optional
  `recordedBy`                ObjectId               Yes User
  `reversalOfPaymentId`       ObjectId/null           No Reversal link
  `createdAt` / `updatedAt`   Date                   Yes Timestamps

**Indexes** - `{ tenantId: 1, invoiceId: 1, paymentDate: -1 }` -
`{ tenantId: 1, customerId: 1, paymentDate: -1 }`

A payment allocation must be transactional: create the payment,
update/recalculate invoice paid/balance totals and write an audit event
together. Reject allocations above the outstanding balance unless a
documented overpayment workflow exists.

### 6.8 `documentSequences`

Generates tenant-local quotation and invoice numbers safely.

  Field            Type         Required Notes
  ---------------- ---------- ---------- ------------------------
  `_id`            ObjectId          Yes Primary key
  `tenantId`       ObjectId          Yes Tenant
  `documentType`   String            Yes `quotation`, `invoice`
  `prefix`         String            Yes Configurable prefix
  `nextNumber`     Number            Yes Next available integer
  `padding`        Number            Yes Display padding
  `updatedAt`      Date              Yes Timestamp

**Indexes** - Unique: `{ tenantId: 1, documentType: 1 }`

Allocate sequence numbers atomically. Do not generate numbers by
counting existing documents. Define what happens when a draft is
abandoned; do not reuse issued document numbers.

------------------------------------------------------------------------

## 7. StockFlow collections

### 7.1 `inventoryProducts`

  Field                       Type                  Required Notes
  --------------------------- ---------------- ------------- -----------------------------
  `_id`                       ObjectId                   Yes Primary key
  `tenantId`                  ObjectId                   Yes Tenant
  `sku`                       String             Conditional Tenant-local unique code
  `name`                      String                     Yes Product name
  `description`               String/null                 No Description
  `categoryId`                ObjectId/null               No Category
  `unitOfMeasure`             String                     Yes `each`, `kg`, `litre`, etc.
  `costPriceMinor`            Number/null                 No Cost snapshot/value
  `sellingPriceMinor`         Number/null                 No Optional selling price
  `currency`                  String                     Yes Currency
  `reorderLevel`              Decimal/Number              No Low-stock threshold
  `trackStock`                Boolean                    Yes Whether quantity is tracked
  `status`                    String                     Yes `active`, `archived`
  `createdBy`                 ObjectId                   Yes User
  `createdAt` / `updatedAt`   Date                       Yes Timestamps

**Indexes** - Unique partial: `{ tenantId: 1, sku: 1 }` when SKU
exists. - `{ tenantId: 1, status: 1, name: 1 }` -
`{ tenantId: 1, categoryId: 1, status: 1 }`

Do not treat a product's current cost or selling price as the historical
cost of a past movement or sale. Store the relevant cost snapshot on the
movement/source record.

### 7.2 `categories`

  Field                       Type              Required Notes
  --------------------------- --------------- ---------- ----------------------
  `_id`                       ObjectId               Yes Primary key
  `tenantId`                  ObjectId               Yes Tenant
  `name`                      String                 Yes Category name
  `description`               String/null             No Optional
  `parentCategoryId`          ObjectId/null           No Future hierarchy
  `status`                    String                 Yes `active`, `archived`
  `createdAt` / `updatedAt`   Date                   Yes Timestamps

**Indexes** - Unique: `{ tenantId: 1, name: 1 }` -
`{ tenantId: 1, parentCategoryId: 1 }`

### 7.3 `suppliers`

  Field                       Type            Required Notes
  --------------------------- ------------- ---------- ----------------------
  `_id`                       ObjectId             Yes Primary key
  `tenantId`                  ObjectId             Yes Tenant
  `name`                      String               Yes Supplier name
  `contactName`               String/null           No Contact person
  `email`                     String/null           No Contact
  `phone`                     String/null           No Contact
  `registrationNumber`        String/null           No Optional
  `address`                   Object/null           No Structured address
  `notes`                     String/null           No Optional
  `status`                    String               Yes `active`, `archived`
  `createdAt` / `updatedAt`   Date                 Yes Timestamps

**Indexes** - `{ tenantId: 1, status: 1, name: 1 }`

Supplier names need not be globally unique.

### 7.4 `stockLocations`

Supports one or more storage locations/branches.

  ------------------------------------------------------------------------
  Field            Type                          Required Notes
  ---------------- ---------------- --------------------- ----------------
  `_id`            ObjectId                           Yes Primary key

  `tenantId`       ObjectId                           Yes Tenant

  `code`           String                             Yes Tenant-local
                                                          location code

  `name`           String                             Yes Location name

  `address`        Object/null                         No Optional

  `isDefault`      Boolean                            Yes One default per
                                                          tenant, enforced
                                                          in service/index

  `status`         String                             Yes `active`,
                                                          `archived`

  `createdAt` /    Date                               Yes Timestamps
  `updatedAt`                                             
  ------------------------------------------------------------------------

**Indexes** - Unique: `{ tenantId: 1, code: 1 }` -
`{ tenantId: 1, status: 1 }` - Partial unique index for one default
location per tenant, if supported and tested.

### 7.5 `stockMovements`

The stock movement ledger is the authoritative history of inventory
quantity changes.

  -------------------------------------------------------------------------------------
  Field                    Type                          Required Notes
  ------------------------ ---------------- --------------------- ---------------------
  `_id`                    ObjectId                           Yes Primary key

  `tenantId`               ObjectId                           Yes Tenant

  `productId`              ObjectId                           Yes Inventory product

  `locationId`             ObjectId                           Yes Stock location

  `movementType`           String                             Yes Controlled enum

  `quantity`               Decimal/Number                     Yes Positive quantity
                                                                  input

  `quantityDelta`          Decimal/Number                     Yes Signed effect on
                                                                  on-hand

  `unitCostMinor`          Number/null                         No Cost snapshot per
                                                                  defined unit

  `currency`               String/null                         No Cost currency

  `sourceType`             String/null                         No `purchase_order`,
                                                                  `invoice`,
                                                                  `adjustment`, etc.

  `sourceId`               ObjectId/null                       No Source document

  `reference`              String/null                         No Human reference

  `reason`                 String/null                Conditional Required for
                                                                  adjustment/reversal

  `reversalOfMovementId`   ObjectId/null                       No Original movement

  `idempotencyKey`         String/null                         No Prevent duplicate
                                                                  effects

  `createdBy`              ObjectId                           Yes User/system actor

  `occurredAt`             Date                               Yes Event timestamp

  `createdAt`              Date                               Yes Persistence timestamp
  -------------------------------------------------------------------------------------

**Indexes** -
`{ tenantId: 1, productId: 1, locationId: 1, occurredAt: -1 }` -
`{ tenantId: 1, locationId: 1, occurredAt: -1 }` -
`{ tenantId: 1, sourceType: 1, sourceId: 1 }` - Unique partial:
`{ tenantId: 1, idempotencyKey: 1 }` - Unique partial/appropriate:
`{ tenantId: 1, reversalOfMovementId: 1 }` only if business rules permit
a single reversal.

Posted movements are append-only. Corrections create a new movement.

### 7.6 `stockBalances` (recommended materialised balance)

Although the ledger is authoritative, a separate balance collection can
make frequent on-hand queries efficient. It is a cache/projection, not
an independent source of truth.

  ---------------------------------------------------------------------------------
  Field                Type                          Required Notes
  -------------------- ---------------- --------------------- ---------------------
  `_id`                ObjectId                           Yes Primary key

  `tenantId`           ObjectId                           Yes Tenant

  `productId`          ObjectId                           Yes Product

  `locationId`         ObjectId                           Yes Location

  `quantityOnHand`     Decimal/Number                     Yes Current available
                                                              physical quantity

  `quantityReserved`   Decimal/Number                     Yes Reserved quantity if
                                                              reservations enabled

  `version`            Number                             Yes Optimistic
                                                              concurrency/version

  `updatedAt`          Date                               Yes Timestamp
  ---------------------------------------------------------------------------------

**Indexes** - Unique: `{ tenantId: 1, productId: 1, locationId: 1 }` -
`{ tenantId: 1, locationId: 1, updatedAt: -1 }`

On-hand balance must be reconcilable to the sum of posted movement
deltas. Define whether available quantity equals
`quantityOnHand - quantityReserved`.

### 7.7 `stockAdjustments`

Header/approval record for manual adjustments. The resulting ledger
movements remain in `stockMovements`.

  Field                       Type              Required Notes
  --------------------------- --------------- ---------- --------------------------------
  `_id`                       ObjectId               Yes Primary key
  `tenantId`                  ObjectId               Yes Tenant
  `adjustmentNumber`          String                 Yes Tenant-local reference
  `status`                    String                 Yes `draft`, `posted`, `cancelled`
  `reason`                    String                 Yes Required explanation
  `notes`                     String/null             No Optional
  `createdBy`                 ObjectId               Yes User
  `postedBy`                  ObjectId/null           No User
  `postedAt`                  Date/null               No Timestamp
  `createdAt` / `updatedAt`   Date                   Yes Timestamps

Line details can be stored in a separate `stockAdjustmentItems`
collection if multiple products/locations are included. Each posted line
creates a corresponding movement.

### 7.8 `purchaseOrders`

  --------------------------------------------------------------------------------------
  Field                   Type                          Required Notes
  ----------------------- ---------------- --------------------- -----------------------
  `_id`                   ObjectId                           Yes Primary key

  `tenantId`              ObjectId                           Yes Tenant

  `supplierId`            ObjectId                           Yes Supplier

  `purchaseOrderNumber`   String                             Yes Tenant-local reference

  `status`                String                             Yes `draft`, `sent`,
                                                                 `partially_received`,
                                                                 `received`, `cancelled`

  `orderDate`             Date                               Yes Date-only semantic

  `expectedDate`          Date/null                           No Date-only semantic

  `currency`              String                             Yes Currency

  `subtotalMinor`         Number                             Yes Integer

  `taxTotalMinor`         Number                             Yes Integer

  `totalMinor`            Number                             Yes Integer

  `supplierSnapshot`      Object                             Yes Historical supplier
                                                                 details

  `notes`                 String/null                         No Optional

  `createdBy`             ObjectId                           Yes User

  `createdAt` /           Date                               Yes Timestamps
  `updatedAt`                                                    
  --------------------------------------------------------------------------------------

**Indexes** - Unique: `{ tenantId: 1, purchaseOrderNumber: 1 }` -
`{ tenantId: 1, status: 1, orderDate: -1 }` -
`{ tenantId: 1, supplierId: 1, orderDate: -1 }`

### 7.9 `purchaseOrderItems`

  Field                       Type               Required Notes
  --------------------------- ---------------- ---------- -------------------
  `_id`                       ObjectId                Yes Primary key
  `tenantId`                  ObjectId                Yes Tenant
  `purchaseOrderId`           ObjectId                Yes Parent order
  `productId`                 ObjectId                Yes Inventory product
  `description`               String                  Yes Snapshot
  `quantityOrdered`           Decimal/Number          Yes Positive
  `quantityReceived`          Decimal/Number          Yes Starts at zero
  `unitCostMinor`             Number                  Yes Integer
  `currency`                  String                  Yes Currency
  `lineTotalMinor`            Number                  Yes Integer
  `createdAt` / `updatedAt`   Date                    Yes Timestamps

**Indexes** - `{ tenantId: 1, purchaseOrderId: 1 }` -
`{ tenantId: 1, productId: 1 }`

A receipt workflow must create stock movements and update received
quantities atomically or through a recoverable idempotent process.

------------------------------------------------------------------------

## 8. Optional and future collections

Do not create these until a product requirement is approved.

  ------------------------------------------------------------------------
  Collection               Potential use           Trigger to introduce
  ------------------------ ----------------------- -----------------------
  `files`                  Metadata for private    File storage
                           uploads/PDFs/logos      implementation

  `refreshSessions`        Revocable               Authentication design
                           sessions/refresh tokens 

  `passwordResetTokens`    One-time password reset Authentication
                           flow                    implementation

  `quotationVersions`      Immutable quotation     Customer revision
                           revisions               workflow

  `creditNotes` /          Invoice corrections     Confirmed
  `creditNoteItems`                                accounting/document
                                                   scope

  `stockReservations`      Reserve inventory for   QuoteFlow integration
                           confirmed orders        

  `stockTransfers`         Transfer stock between  Multi-location workflow
                           branches                

  `stockAdjustmentItems`   Multi-line stock        Stock adjustment
                           adjustment              implementation

  `notificationJobs`       Durable background      Queue/worker
                           delivery                implementation

  `dataExportJobs`         Customer export         Export feature
                           workflow                

  `supportCases`           Customer support        Support portal
                           workflow                requirement
  ------------------------------------------------------------------------

------------------------------------------------------------------------

## 9. Key relationships

  -----------------------------------------------------------------------
  Parent                  Child                   Relationship
  ----------------------- ----------------------- -----------------------
  User                    Membership              One user to many
                                                  memberships

  Tenant                  Membership              One tenant to many
                                                  memberships

  Tenant                  Subscription            One tenant to many
                                                  subscription history
                                                  records

  Plan                    Subscription            One plan version to
                                                  many subscriptions

  Tenant                  Customer                One tenant to many
                                                  customers

  Customer                Quotation               One customer to many
                                                  quotations

  Quotation               Quotation item          One-to-many

  Customer                Invoice                 One customer to many
                                                  invoices

  Invoice                 Invoice item            One-to-many

  Invoice                 Payment                 One invoice to many
                                                  payment records

  Tenant                  Inventory product       One tenant to many
                                                  products

  Category                Inventory product       One category to many
                                                  products

  Tenant                  Supplier                One tenant to many
                                                  suppliers

  Product + location      Stock movements         One product/location
                                                  pair to many ledger
                                                  movements

  Product + location      Stock balance           One balance per
                                                  product/location pair

  Supplier                Purchase order          One supplier to many
                                                  purchase orders

  Purchase order          Purchase order item     One-to-many
  -----------------------------------------------------------------------

MongoDB references do not enforce relational foreign keys automatically.
Services must verify that every referenced record belongs to the same
tenant before creating or updating a relationship.

------------------------------------------------------------------------

## 10. Index and query strategy

Create indexes based on actual API query patterns and validate them with
explain plans.

### Baseline index rules

-   Every tenant-owned collection needs an index beginning with
    `tenantId` for its common access patterns.
-   Human-readable document numbers must be unique within a tenant.
-   Use compound indexes that match common filters and sort order.
-   Use partial unique indexes for optional fields such as SKU or
    provider reference.
-   Avoid excessive indexes because they increase write cost and
    storage.
-   Review indexes when new filters, reports or sorting options are
    added.

### Example query patterns

``` js
// List the tenant's recent quotations
Quotation.find({ tenantId, status: "sent" })
  .sort({ issueDate: -1 })
  .limit(25);

// Find one invoice safely within the authorised tenant
Invoice.findOne({ _id: invoiceId, tenantId });

// Get a product's movement history at a location
StockMovement.find({ tenantId, productId, locationId })
  .sort({ occurredAt: -1 })
  .limit(50);

// Find low-stock products using the materialised balance
// The service compares balance quantity to product reorder threshold.
```

Do not allow clients to submit raw MongoDB query objects, `$where`,
arbitrary aggregation stages or unrestricted sort keys.

------------------------------------------------------------------------

## 11. Transactions and consistency rules

Use MongoDB multi-document transactions where supported by the selected
deployment. If a workflow cannot use a transaction, implement a durable
state machine, idempotency and reconciliation.

### Record customer payment

Within one transaction: 1. Verify invoice belongs to tenant and is
payable. 2. Verify amount/currency and outstanding balance. 3. Insert
payment record. 4. Recalculate invoice paid amount and balance. 5.
Update invoice status. 6. Insert audit event.

### Post stock movement

Within one transaction: 1. Verify product and location belong to tenant
and are active. 2. Validate movement type, quantity and permissions. 3.
Check stock policy (including negative-stock rule). 4. Insert immutable
stock movement. 5. Update/materialise stock balance using concurrency
control. 6. Insert audit event. 7. Commit.

### Receive purchase order

Within one transaction or recoverable idempotent process: 1. Verify
purchase order and tenant. 2. Validate received quantities do not exceed
outstanding quantity unless over-receipt is allowed. 3. Insert receipt
movement(s). 4. Update received quantities and purchase order status. 5.
Update stock balances. 6. Record audit event.

### Process payment webhook

1.  Verify provider event.
2.  Insert unique webhook event.
3.  Update payment/subscription state once.
4.  Record audit event.
5.  Mark event processed.
6.  Reconcile failures and retries.

------------------------------------------------------------------------

## 12. Data validation and state rules

### Common validation

-   ObjectIds must be valid before database operations.
-   Tenant IDs must be resolved from an authenticated and authorised
    context.
-   Strings have maximum lengths and are normalised where appropriate.
-   Emails are normalised and validated.
-   Monetary values are integers and non-negative unless a specific
    signed adjustment is required.
-   Quantities are finite and conform to the unit's precision.
-   Enums are allowlisted.
-   Date ranges are valid.
-   References must resolve to records in the same tenant.

### Important status transitions

**Quotation** - `draft` may become `sent` or `cancelled`. - `sent` may
become `accepted`, `declined`, `expired` or `cancelled`. - Accepted
quotations should not be silently edited.

**Invoice** - `draft` may become `issued` or `void`. - `issued` may
become `partially_paid`, `paid`, `overdue` or `void` under controlled
rules. - Payment reversal may return the invoice to an unpaid/partially
paid state only through an audited reversal workflow.

**Stock adjustment** - `draft` may become `posted` or `cancelled`. -
`posted` is immutable; corrections use reversing movements.

**Subscription** - Transitions must be defined in the Billing module and
driven by verified events or authorised admin actions.

------------------------------------------------------------------------

## 13. Privacy and data lifecycle

Before launch, document: - Why each personal-information field is
collected. - Who can access it. - How long it is retained. - How it is
corrected, exported and deleted/anonymised. - Which service providers
process it. - Whether data is transferred across borders. - How security
incidents and data subject requests are handled.

Do not store identity numbers, bank account details or sensitive
personal information unless a specific approved feature requires them.
Do not place secrets or unnecessary personal information in audit logs.

Retention periods must be checked against applicable South African legal
and business-record obligations. Do not automatically delete financial
records based on an arbitrary application setting.

------------------------------------------------------------------------

## 14. Backup, migration and recovery

-   Enable managed database backups.
-   Define recovery point and recovery time objectives before
    production.
-   Test restoration to a non-production environment.
-   Version database/index changes.
-   Use repeatable migration scripts for data transformations.
-   Back up before destructive migrations.
-   Make migrations observable and restart-safe.
-   Keep staging and production data separated.
-   Never use real customer data in local development unless
    specifically authorised and appropriately protected.

------------------------------------------------------------------------

## 15. Example document shapes

The following examples are illustrative and omit some fields for
readability.

### Quotation header

``` json
{
  "_id": "ObjectId",
  "tenantId": "ObjectId",
  "customerId": "ObjectId",
  "quotationNumber": "Q-2026-0001",
  "status": "sent",
  "currency": "ZAR",
  "subtotalMinor": 100000,
  "discountMinor": 0,
  "taxTotalMinor": 0,
  "totalMinor": 100000,
  "customerSnapshot": {
    "displayName": "Example Customer",
    "email": "customer@example.co.za"
  },
  "businessSnapshot": {
    "name": "Example Business",
    "email": "info@example.co.za"
  },
  "createdAt": "2026-12-03T08:00:00.000Z"
}
```

### Stock movement

``` json
{
  "_id": "ObjectId",
  "tenantId": "ObjectId",
  "productId": "ObjectId",
  "locationId": "ObjectId",
  "movementType": "receipt",
  "quantity": 20,
  "quantityDelta": 20,
  "unitCostMinor": 2500,
  "currency": "ZAR",
  "sourceType": "purchase_order",
  "sourceId": "ObjectId",
  "createdBy": "ObjectId",
  "occurredAt": "2026-12-03T08:00:00.000Z"
}
```

------------------------------------------------------------------------

## 16. Implementation checklist

### Before creating models

-   [ ] Confirm the repository and current codebase.
-   [ ] Confirm MongoDB Atlas deployment and transaction support.
-   [ ] Approve authentication/session design.
-   [ ] Approve tenant membership and role model.
-   [ ] Confirm monetary precision and rounding rules.
-   [ ] Confirm document numbering policy.
-   [ ] Confirm quotation and invoice state transitions.
-   [ ] Confirm inventory units and quantity precision.
-   [ ] Confirm negative-stock policy.
-   [ ] Confirm stock balance projection strategy.
-   [ ] Confirm data retention and privacy requirements.

### Before accepting database work as complete

-   [ ] Mongoose schemas include required validation.
-   [ ] Indexes are declared and verified in the target environment.
-   [ ] All tenant-owned reads and writes are tenant-scoped.
-   [ ] Cross-tenant reference checks are implemented.
-   [ ] Transactions/idempotency cover critical workflows.
-   [ ] Audit history is created for material actions.
-   [ ] No secrets or raw payment credentials are stored.
-   [ ] Tests cover uniqueness, validation and tenant isolation.
-   [ ] Backup and restore process is documented and tested.

------------------------------------------------------------------------

## 17. Open design decisions

  ---------------------------------------------------------------------------
  ID                Question            Proposed direction  Status
  ----------------- ------------------- ------------------- -----------------
  DB-001            Should              Separate            Confirm
                    quotation/invoice   collections         
                    line items be       initially;          
                    embedded or         immutable snapshots 
                    separate?                               

  DB-002            Should invoice      No, until a defined Proposed
                    payments allow      customer-credit     
                    overpayment?        workflow exists     

  DB-003            How should tax be   Configurable        Professional
                    represented?        codes/rates and     review required
                                        immutable document  
                                        snapshots           

  DB-004            Should StockFlow    No by default;      Proposed
                    allow negative      configurable only   
                    stock?              after explicit      
                                        design              

  DB-005            Is stock balance    Materialised        Proposed
                    stored or           balance plus ledger 
                    calculated?         reconciliation      

  DB-006            How are quotation   Versioned/amended   Confirm
                    revisions handled?  records after       
                                        sending             

  DB-007            Are multiple active No initially        Proposed
                    subscriptions per                       
                    tenant/product                          
                    allowed?                                

  DB-008            What are the        Define per unit of  Open
                    supported           measure             
                    units/decimal                           
                    precision?                              

  DB-009            What are retention  Determine from      Open
                    periods?            business/legal      
                                        requirements        

  DB-010            How are tenant      Document before     Open
                    exports and account public launch       
                    closure handled?                        
  ---------------------------------------------------------------------------

------------------------------------------------------------------------

## 18. Change log

  -----------------------------------------------------------------------
  Version                 Date                    Changes
  ----------------------- ----------------------- -----------------------
  0.1.0                   3 December 2026         Initial proposed
                                                  database design for EME
                                                  SaaS Core, QuoteFlow
                                                  and StockFlow

  -----------------------------------------------------------------------
