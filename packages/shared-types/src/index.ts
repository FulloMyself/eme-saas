export type ApiError = { code: string; message: string; details?: unknown; requestId?: string }

export type Membership = {
  tenantId: string
  tenantName: string
  tenantStatus: 'active' | 'suspended' | 'closed'
  role: string
  subscription?: {
    status: 'unassigned' | 'pending' | 'trialing' | 'active' | 'past_due' | 'grace_period' | 'suspended' | 'cancelled' | 'expired'
    accessAllowed: boolean
    planName?: string
    trialEndsAt?: string
    graceEndsAt?: string
    currentPeriodEnd?: string
  }
}
export type CurrentUser = { id: string; name: string; email: string; platformAdmin: boolean }
export type Me = { user: CurrentUser; memberships: Membership[] }
export type CustomerAddress = {
  line1?: string
  line2?: string
  city?: string
  province?: string
  postalCode?: string
  country?: string
}
export type TenantProfile = {
  id: string
  name: string
  country: string
  currency: string
  timezone: string
  contactEmail?: string
  contactPhone?: string
  vatNumber?: string
  registrationNumber?: string
  businessAddress?: CustomerAddress
}
export type UserProfile = {
  personal: {
    name: string
    email: string
    phone?: string
    emailVerified: boolean
    pendingEmail?: string
  }
  identity: {
    isSet: boolean
    encryptionConfigured: boolean
  }
  emailChangeConfigured: boolean
}
export type PlatformTenant = {
  id: string
  name: string
  contactEmail?: string
  status: 'active' | 'suspended' | 'closed'
  country: string
  createdAt: string
  memberCount: number
}
export type PlatformUser = {
  id: string
  name: string
  email: string
  status: 'active' | 'disabled'
  platformAdmin: boolean
  lastLoginAt?: string | null
  createdAt: string
  workspaceCount: number
}
export type PlatformOverview = {
  tenantCount: number
  activeTenantCount: number
  suspendedTenantCount: number
  closedTenantCount: number
  newTenantCount: number
  userCount: number
  activeUserCount: number
  disabledUserCount: number
  billing: {
    totalSubscriptions: number
    activeSubscriptionCount: number
    trialingSubscriptionCount: number
    pastDueSubscriptionCount: number
    suspendedSubscriptionCount: number
    cancelledSubscriptionCount: number
    unassignedTenantCount: number
    collectedLast30DaysMinor: number
    currency: string
  }
  recentActivity: Array<{
    id: string
    title: string
    entityType: string
    resourceName?: string
    tenantName: string
    actorName: string
    occurredAt: string
  }>
}
export type TenantBilling = {
  subscription: null | {
    id: string
    status: 'pending' | 'trialing' | 'active' | 'past_due' | 'grace_period' | 'suspended' | 'cancelled' | 'expired'
    accessAllowed: boolean
    plan: {
      code: string
      name: string
      billingInterval: 'month' | 'year' | 'none'
      priceMinor: number
      currency: string
      entitlements: Record<string, unknown>
    }
    trialStartsAt?: string
    trialEndsAt?: string
    currentPeriodStart?: string
    currentPeriodEnd?: string
    graceEndsAt?: string
    cancelAtPeriodEnd: boolean
  }
  payments: Array<{
    id: string
    amountMinor: number
    currency: string
    status: 'created' | 'pending' | 'succeeded' | 'failed' | 'refunded' | 'reversed'
    provider: 'manual' | 'payfast' | 'paystack'
    providerReference?: string
    paidAt?: string
    notes?: string
    createdAt: string
  }>
}
export type TenantBillingPlan = {
  code: string
  name: string
  billingInterval: 'month'
  priceMinor: number
  currency: string
  status: 'draft'
  isPublic: false
  version: number
}
export type PlatformBilling = {
  billing: PlatformOverview['billing']
  plans: Array<{
    id: string
    productCode: string
    code: string
    name: string
    billingInterval: 'month' | 'year' | 'none'
    priceMinor: number
    currency: string
    status: 'draft' | 'active' | 'retired'
    isPublic: boolean
    version: number
  }>
  subscriptions: Array<{
    id: string | null
    tenantId: string
    tenantName: string
    status: 'unassigned' | 'pending' | 'trialing' | 'active' | 'past_due' | 'grace_period' | 'suspended' | 'cancelled' | 'expired'
    accessAllowed: boolean
    planName?: string
    billingInterval?: 'month' | 'year' | 'none'
    planId?: string
    priceMinor?: number
    currency?: string
    trialEndsAt?: string
    graceEndsAt?: string
    currentPeriodEnd?: string
  }>
  recentPayments: Array<{
    id: string
    tenantName: string
    amountMinor: number
    currency: string
    reference?: string
    paidAt?: string
  }>
  recentPlanRequests: Array<{
    id: string
    tenantName: string
    planCode: string
    planName: string
    priceMinor: number
    currency: string
    requestedAt: string
  }>
}
export type Quotation = {
  id: string
  tenantId: string
  quotationNumber: string
  status: 'draft' | 'sent' | 'accepted' | 'declined' | 'expired' | 'cancelled'
  issueDate: string
  currency: string
  totalMinor: number
  customerSnapshot: { displayName: string }
}
export type QuoteFlowDashboard = {
  customerCount: number
  catalogueItemCount: number
  quotationCount: number
  invoiceCount: number
  quotationFunnel: {
    draftCount: number
    sentCount: number
    acceptedCount: number
    invoicedCount: number
    conversionRateBps: number
  }
  monthlyActivity: Array<{
    month: string
    customers: number
    quotations: number
    invoices: number
  }>
  recentActivity: Array<{
    id: string
    action: string
    category: 'customer' | 'quotation' | 'invoice' | 'payment'
    title: string
    description: string
    actorName?: string
    occurredAt: string
    amountMinor?: number
    currency?: string
  }>
  amountInvoicedMinor?: number
  amountCollectedMinor?: number
  balanceDueMinor?: number
}

export type Customer = {
  id: string
  tenantId: string
  customerType: 'individual' | 'business'
  displayName: string
  legalName?: string
  email?: string
  phone?: string
  billingAddress?: CustomerAddress
  deliveryAddress?: CustomerAddress
  registrationNumber?: string
  vatNumber?: string
  status: 'active' | 'archived'
}

export type CatalogueItem = {
  id: string
  tenantId: string
  itemType: 'product' | 'service'
  code?: string
  name: string
  description?: string
  unit?: string
  unitPriceMinor: number
  currency: string
  taxCode?: string
  taxRateBps?: number
  status: 'active' | 'archived'
}
