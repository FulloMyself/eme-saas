import { Fragment, useState } from 'react'
import type { FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Building2, Check, CreditCard, LogOut, Search, Shield, Users } from 'lucide-react'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { apiRequest as api } from '@eme/api-client'
import type { Me, PlatformBilling, PlatformOverview, PlatformTenant, PlatformUser } from '@eme/shared-types'

type Page<T> = { data: T[]; meta: { total: number; page: number; limit: number } }
type StatusUpdate = { id: string; status: 'active' | 'suspended' | 'disabled' }
type BillingPage = { data: PlatformBilling; meta: Page<unknown>['meta'] }
type PaymentInput = {
  planId: string
  amountMinor: number
  reference: string
  notes?: string
  idempotencyKey: string
}
const pageSize = 25

const formatDate = (value?: string | null) => value
  ? new Intl.DateTimeFormat('en-ZA', { dateStyle: 'medium' }).format(new Date(value))
  : 'Never'
const moneyMinor = (minor: number, currency = 'ZAR') =>
  new Intl.NumberFormat('en-ZA', { style: 'currency', currency }).format(minor / 100)

function PlatformLayout({ me, onLogout }: {
  me: Me
  onLogout: () => void
}) {
  const location = useLocation()
  const links = [
    { to: '/', label: 'Overview', icon: Shield },
    { to: '/workspaces', label: 'Workspaces', icon: Building2 },
    { to: '/billing', label: 'Billing', icon: CreditCard },
    { to: '/users', label: 'Users', icon: Users },
  ]
  return (
    <div className="app-shell platform-shell">
      <aside>
        <Link className="brand" to="/">
          <img className="brand-mark" src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" />
          <span>EME Platform</span>
        </Link>
        <div className="tenant-name">PLATFORM ADMIN</div>
        <nav>
          {links.map(({ to, label, icon: Icon }) => (
            <Link className={location.pathname === to ? 'nav-link active' : 'nav-link'} to={to} key={to}>
              <Icon size={18} /> {label}
            </Link>
          ))}
        </nav>
        <div className="account">
          <div className="account-copy"><strong>{me.user.name}</strong><span>{me.user.email}</span></div>
          <button className="icon-button" onClick={onLogout} aria-label="Sign out" title="Sign out"><LogOut size={18} /></button>
        </div>
      </aside>
      <main>
        <Routes>
          <Route path="/" element={<PlatformOverviewPage />} />
          <Route path="/workspaces" element={<PlatformTenantsPage />} />
          <Route path="/billing" element={<PlatformBillingPage />} />
          <Route path="/users" element={<PlatformUsersPage me={me} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  )
}

function PlatformOverviewPage() {
  const overview = useQuery({
    queryKey: ['platform-admin-overview'],
    queryFn: () => api<{ data: PlatformOverview }>('/api/v1/platform-admin/overview'),
  })
  const data = overview.data?.data
  return (
    <section>
      <div className="page-heading">
        <div><p className="eyebrow">Established Media And Enterprises</p><h1>Platform overview</h1></div>
        <span className="count-pill platform-pill">Internal operations</span>
      </div>
      {overview.error && <p className="form-error" role="alert">{overview.error.message}</p>}
      <div className="metric-grid platform-metrics">
        <article><span>Total workspaces</span><strong>{data?.tenantCount ?? '—'}</strong><small>{data?.newTenantCount ?? '—'} created in the last 30 days</small></article>
        <article><span>Active workspaces</span><strong>{data?.activeTenantCount ?? '—'}</strong><small>Currently available to their teams</small></article>
        <article><span>Suspended workspaces</span><strong>{data?.suspendedTenantCount ?? '—'}</strong><small>{data?.closedTenantCount ?? '—'} closed</small></article>
        <article><span>User accounts</span><strong>{data?.userCount ?? '—'}</strong><small>{data?.activeUserCount ?? '—'} active · {data?.disabledUserCount ?? '—'} disabled</small></article>
      </div>
      <div className="dashboard-panel platform-billing-summary">
        <div className="dashboard-panel-heading">
          <div><p className="eyebrow">Subscription operations</p><h2>Billing snapshot</h2></div>
          <Link className="table-action" to="/billing">Manage billing</Link>
        </div>
        <div className="platform-billing-stats">
          <div><span>Trials</span><strong>{data?.billing.trialingSubscriptionCount ?? '—'}</strong></div>
          <div><span>Active subscriptions</span><strong>{data?.billing.activeSubscriptionCount ?? '—'}</strong></div>
          <div><span>Past due</span><strong>{data?.billing.pastDueSubscriptionCount ?? '—'}</strong></div>
          <div><span>Access paused</span><strong>{data?.billing.suspendedSubscriptionCount ?? '—'}</strong></div>
          <div><span>Cancelled</span><strong>{data?.billing.cancelledSubscriptionCount ?? '—'}</strong></div>
          <div><span>Awaiting assignment</span><strong>{data?.billing.unassignedTenantCount ?? '—'}</strong></div>
          <div><span>Recorded in last 30 days</span><strong>{data ? moneyMinor(data.billing.collectedLast30DaysMinor, data.billing.currency) : '—'}</strong></div>
        </div>
        <p className="billing-disclaimer">Manual records only. No online checkout or automatic charges are enabled.</p>
      </div>
      <section className="dashboard-panel platform-activity">
        <div className="dashboard-panel-heading">
          <div><p className="eyebrow">Across the platform</p><h2>Recent activity</h2></div>
          <span className="panel-tag">Latest {data?.recentActivity.length ?? 0}</span>
        </div>
        {data?.recentActivity.length ? <ol className="activity-list">
          {data.recentActivity.map((event) => <li key={event.id}>
            <span className="activity-icon activity-platform"><Shield size={16} /></span>
            <div className="activity-copy">
              <strong>{event.title}</strong>
              <span>{event.resourceName ?? event.entityType} · {event.tenantName}</span>
              <small>By {event.actorName} · {formatDate(event.occurredAt)}</small>
            </div>
          </li>)}
        </ol> : <p className="activity-empty">
          {overview.isLoading ? 'Loading platform activity…' : 'Platform events will appear here as workspaces and accounts are managed.'}
        </p>}
      </section>
      <div className="platform-privacy-note">
        <Shield size={16} />
        <p>This internal view shows workspace and account operations. Customer documents and financial details remain in their tenant workspaces.</p>
      </div>
    </section>
  )
}

function ManualPaymentForm({ plans, onCancel, onSubmit, pending }: {
  plans: PlatformBilling['plans']
  onCancel: () => void
  onSubmit: (input: PaymentInput) => void
  pending: boolean
}) {
  const billablePlans = plans.filter((plan) => plan.priceMinor > 0 && plan.billingInterval !== 'none')
  const [planId, setPlanId] = useState(billablePlans[0]?.id ?? '')
  const selectedPlan = billablePlans.find((plan) => plan.id === planId)
  const [amount, setAmount] = useState(selectedPlan ? (selectedPlan.priceMinor / 100).toFixed(2) : '')
  const [reference, setReference] = useState('')
  const [notes, setNotes] = useState('')
  const [idempotencyKey] = useState(() => globalThis.crypto.randomUUID())

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedPlan) return
    onSubmit({
      planId,
      amountMinor: Math.round(Number(amount) * 100),
      reference: reference.trim(),
      notes: notes.trim() || undefined,
      idempotencyKey,
    })
  }

  return <form className="billing-payment-form" onSubmit={submit}>
    <label>Plan
      <select value={planId} onChange={(event) => {
        setPlanId(event.target.value)
        const plan = billablePlans.find((item) => item.id === event.target.value)
        setAmount(plan ? (plan.priceMinor / 100).toFixed(2) : '')
      }}>
        {billablePlans.map((plan) => <option value={plan.id} key={plan.id}>
          {plan.name} · {moneyMinor(plan.priceMinor, plan.currency)} / {plan.billingInterval}
        </option>)}
      </select>
    </label>
    <label>Amount received ({selectedPlan?.currency ?? 'ZAR'})
      <input type="number" min="0.01" step="0.01" required value={amount} onChange={(event) => setAmount(event.target.value)} />
    </label>
    <label>Payment reference
      <input required maxLength={160} value={reference} onChange={(event) => setReference(event.target.value)} />
    </label>
    <label>Notes (optional)
      <input maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} />
    </label>
    <div className="billing-form-actions">
      <button className="table-action" type="button" onClick={onCancel}>Cancel</button>
      <button className="primary-button" type="submit" disabled={pending || !selectedPlan || Number(amount) <= 0}>
        {pending ? 'Recording…' : 'Record payment'}
      </button>
    </div>
  </form>
}

function PlatformBillingPage() {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [paymentFor, setPaymentFor] = useState<string | null>(null)
  const [error, setError] = useState('')
  const client = useQueryClient()
  const query = search.trim()
  const params = new URLSearchParams({ limit: '50', page: String(page) })
  if (query) params.set('q', query)
  const billing = useQuery({
    queryKey: ['platform-admin-billing', query, page],
    queryFn: () => api<BillingPage>(`/api/v1/platform-admin/billing?${params.toString()}`),
  })
  const refresh = () => {
    setError('')
    client.invalidateQueries({ queryKey: ['platform-admin-billing'] })
    client.invalidateQueries({ queryKey: ['platform-admin-overview'] })
  }
  const initializePlans = useMutation({
    mutationFn: () => api('/api/v1/platform-admin/billing/plans/initialize', { method: 'POST' }),
    onSuccess: refresh,
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Draft plans could not be initialized'),
  })
  const startTrial = useMutation({
    mutationFn: (tenantId: string) => api(`/api/v1/platform-admin/billing/tenants/${tenantId}/trial`, { method: 'POST' }),
    onSuccess: refresh,
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Trial could not be started'),
  })
  const changeStatus = useMutation({
    mutationFn: ({ subscriptionId, status }: { subscriptionId: string; status: 'past_due' | 'suspended' | 'cancelled' }) =>
      api(`/api/v1/platform-admin/billing/subscriptions/${subscriptionId}/status`, {
        method: 'PATCH', body: JSON.stringify({ status }),
      }),
    onSuccess: refresh,
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Subscription status could not be changed'),
  })
  const recordPayment = useMutation({
    mutationFn: ({ subscriptionId, ...input }: PaymentInput & { subscriptionId: string }) =>
      api(`/api/v1/platform-admin/billing/subscriptions/${subscriptionId}/payments`, {
        method: 'POST', body: JSON.stringify(input),
      }),
    onSuccess: () => {
      setPaymentFor(null)
      refresh()
    },
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Payment could not be recorded'),
  })
  const data = billing.data?.data
  const paidPlans = data?.plans.filter((plan) => plan.priceMinor > 0 && plan.billingInterval !== 'none') ?? []
  const hasDraftPlans = paidPlans.length > 0
  function confirmSubscriptionStatus(tenantName: string, subscriptionId: string, status: 'past_due' | 'suspended' | 'cancelled') {
    const message = status === 'past_due'
      ? `Mark ${tenantName}'s paid subscription past due and begin the 7-day grace period?`
      : status === 'suspended'
        ? `Pause API access for ${tenantName}?`
        : `Cancel ${tenantName}'s subscription?`
    if (window.confirm(message)) changeStatus.mutate({ subscriptionId, status })
  }

  return <section>
    <div className="page-heading">
      <div><p className="eyebrow">EME internal operations</p><h1>Subscription billing</h1></div>
      <span className="count-pill">{billing.data?.meta.total ?? 0} workspaces</span>
    </div>
    <p className="billing-disclaimer">
      Billing is admin-managed only. Listed monthly prices are drafts, no live gateway or automatic charge is active,
      and payment records represent externally received funds.
    </p>
    {data && <div className="metric-grid platform-metrics">
      <article><span>Active</span><strong>{data.billing.activeSubscriptionCount}</strong><small>Paid or manually enabled</small></article>
      <article><span>Trials</span><strong>{data.billing.trialingSubscriptionCount}</strong><small>14-day trial period</small></article>
      <article><span>Past due</span><strong>{data.billing.pastDueSubscriptionCount}</strong><small>Within the 7-day grace period</small></article>
      <article><span>Access paused</span><strong>{data.billing.suspendedSubscriptionCount}</strong><small>Grace period ended or manually suspended</small></article>
      <article><span>Cancelled</span><strong>{data.billing.cancelledSubscriptionCount}</strong><small>Access ends at period close when applicable</small></article>
      <article><span>Unassigned</span><strong>{data.billing.unassignedTenantCount}</strong><small>Existing workspaces without a subscription</small></article>
      <article><span>Collected · 30 days</span><strong className="money-metric">{moneyMinor(data.billing.collectedLast30DaysMinor, data.billing.currency)}</strong><small>Manually recorded subscription payments</small></article>
    </div>}
    {(billing.error || error) && <p className="form-error" role="alert">{error || billing.error?.message}</p>}

    <section className="dashboard-panel platform-billing-plans">
      <div className="dashboard-panel-heading">
        <div><p className="eyebrow">Catalog</p><h2>Draft plans</h2></div>
        {!hasDraftPlans && <button className="primary-button" disabled={initializePlans.isPending} onClick={() => initializePlans.mutate()}>
          {initializePlans.isPending ? 'Initializing…' : 'Initialize draft plans'}
        </button>}
      </div>
      {data?.plans.length ? <div className="billing-plan-list">
        {data.plans.map((plan) => <div key={plan.id}>
          <strong>{plan.name}</strong>
          <span>{plan.billingInterval === 'none' ? 'Trial' : `${moneyMinor(plan.priceMinor, plan.currency)} / ${plan.billingInterval}`}</span>
          <span className={`status ${plan.status}`}>{plan.status}</span>
          <small>{plan.isPublic ? 'Public' : 'Internal only'} · v{plan.version}</small>
        </div>)}
      </div> : <p className="table-empty">{billing.isLoading ? 'Loading plans…' : 'No plan catalog found. Initialize the draft catalog to enable manual payment records.'}</p>}
      <p className="billing-disclaimer">Draft prices are not customer-facing; confirm approved prices and entitlements before any plan is published.</p>
    </section>

    <label className="platform-search"><Search size={16} /><input value={search} onChange={(event) => {
      setSearch(event.target.value)
      setPage(1)
    }} placeholder="Search workspace name" aria-label="Search billing workspaces" /></label>
    <div className="table-wrap">
      <table><thead><tr><th>Workspace</th><th>Plan</th><th>Status</th><th>Trial / period end</th><th>Actions</th></tr></thead>
        <tbody>{data?.subscriptions.map((subscription) => {
          const subscriptionId = subscription.id
          const endDate = ['past_due', 'grace_period'].includes(subscription.status)
            ? subscription.graceEndsAt
            : subscription.trialEndsAt ?? subscription.currentPeriodEnd
          return <Fragment key={subscription.tenantId}>
            <tr>
              <td className="primary-cell">{subscription.tenantName}</td>
              <td>{subscription.planName ?? 'Not assigned'}{subscription.priceMinor !== undefined
                ? <small className="billing-table-sub">{moneyMinor(subscription.priceMinor, subscription.currency)} / {subscription.billingInterval}</small>
                : null}</td>
              <td><span className={`status ${subscription.status}`}>{subscription.status.replaceAll('_', ' ')}</span></td>
              <td>{formatDate(endDate)}</td>
              <td className="billing-actions">
                {subscription.status === 'unassigned' && <button className="table-action"
                  disabled={startTrial.isPending} onClick={() => startTrial.mutate(subscription.tenantId)}>Start 14-day trial</button>}
                {subscriptionId && subscription.status === 'active' && (subscription.priceMinor ?? 0) > 0 && <button className="table-action"
                  disabled={changeStatus.isPending} onClick={() => confirmSubscriptionStatus(subscription.tenantName, subscriptionId, 'past_due')}>Mark past due</button>}
                {subscriptionId && !['suspended', 'cancelled', 'expired'].includes(subscription.status) && <button className="table-action"
                  disabled={changeStatus.isPending} onClick={() => confirmSubscriptionStatus(subscription.tenantName, subscriptionId, 'suspended')}>Suspend</button>}
                {subscriptionId && !['past_due', 'grace_period', 'suspended', 'cancelled', 'expired'].includes(subscription.status) && <button className="table-action"
                  disabled={changeStatus.isPending} onClick={() => confirmSubscriptionStatus(subscription.tenantName, subscriptionId, 'cancelled')}>Cancel</button>}
                {subscriptionId && paidPlans.length > 0 && <button className="table-action"
                  onClick={() => setPaymentFor(paymentFor === subscriptionId ? null : subscriptionId)}>Record payment</button>}
              </td>
            </tr>
            {paymentFor === subscriptionId && subscriptionId && <tr><td colSpan={5}>
              <ManualPaymentForm plans={data?.plans ?? []} pending={recordPayment.isPending}
                onCancel={() => setPaymentFor(null)}
                onSubmit={(input) => recordPayment.mutate({ subscriptionId, ...input })} />
            </td></tr>}
          </Fragment>
        })}</tbody>
      </table>
      {billing.isLoading && <p className="table-empty">Loading subscription records…</p>}
      {!billing.isLoading && !billing.error && data?.subscriptions.length === 0 && <p className="table-empty">No workspaces match this search.</p>}
    </div>
    <section className="dashboard-panel platform-billing-plans">
      <div className="dashboard-panel-heading">
        <div><p className="eyebrow">Tenant enquiries</p><h2>Recent tier requests</h2></div>
        <span className="panel-tag">Latest {data?.recentPlanRequests.length ?? 0}</span>
      </div>
      {data?.recentPlanRequests.length ? <div className="table-wrap billing-payment-list">
        <table><thead><tr><th>Workspace</th><th>Requested tier</th><th>Indicative price</th><th>Requested</th></tr></thead>
          <tbody>{data.recentPlanRequests.map((request) => <tr key={request.id}>
            <td className="primary-cell">{request.tenantName}</td>
            <td>{request.planName}</td>
            <td>{moneyMinor(request.priceMinor, request.currency)} / month</td>
            <td>{formatDate(request.requestedAt)}</td>
          </tr>)}</tbody>
        </table>
      </div> : <p className="table-empty">No tenant tier requests yet.</p>}
      <p className="billing-disclaimer">Requests are enquiries only; follow up with the workspace before updating its subscription or recording payment.</p>
    </section>
    <section className="dashboard-panel platform-billing-plans">
      <div className="dashboard-panel-heading">
        <div><p className="eyebrow">Internal ledger</p><h2>Recent subscription receipts</h2></div>
        <span className="panel-tag">Latest {data?.recentPayments.length ?? 0}</span>
      </div>
      {data?.recentPayments.length ? <div className="table-wrap billing-payment-list">
        <table><thead><tr><th>Workspace</th><th>Amount</th><th>Reference</th><th>Recorded</th></tr></thead>
          <tbody>{data.recentPayments.map((payment) => <tr key={payment.id}>
            <td className="primary-cell">{payment.tenantName}</td>
            <td>{moneyMinor(payment.amountMinor, payment.currency)}</td>
            <td>{payment.reference || '—'}</td>
            <td>{formatDate(payment.paidAt)}</td>
          </tr>)}</tbody>
        </table>
      </div> : <p className="table-empty">No successful subscription receipts have been recorded.</p>}
    </section>
    {billing.data && <PlatformPagination meta={billing.data.meta} onPageChange={setPage} />}
  </section>
}

function PlatformPagination({ meta, onPageChange }: {
  meta: Page<unknown>['meta']
  onPageChange: (page: number) => void
}) {
  const first = meta.total ? (meta.page - 1) * meta.limit + 1 : 0
  const last = Math.min(meta.page * meta.limit, meta.total)
  return <div className="platform-pagination">
    <span>Showing {first}–{last} of {meta.total}</span>
    <div>
      <button className="table-action" disabled={meta.page <= 1} onClick={() => onPageChange(meta.page - 1)}>Previous</button>
      <button className="table-action" disabled={last >= meta.total} onClick={() => onPageChange(meta.page + 1)}>Next</button>
    </div>
  </div>
}

function PlatformTenantsPage() {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [error, setError] = useState('')
  const client = useQueryClient()
  const query = search.trim()
  const params = new URLSearchParams({ limit: String(pageSize), page: String(page) })
  if (query) params.set('q', query)
  const tenants = useQuery({
    queryKey: ['platform-admin-tenants', query, page],
    queryFn: () => api<Page<PlatformTenant>>(`/api/v1/platform-admin/tenants?${params.toString()}`),
  })
  const updateStatus = useMutation({
    mutationFn: ({ id, status }: StatusUpdate) => api(`/api/v1/platform-admin/tenants/${id}/status`, {
      method: 'PATCH', body: JSON.stringify({ status }),
    }),
    onSuccess: () => {
      setError('')
      client.invalidateQueries({ queryKey: ['platform-admin-tenants'] })
      client.invalidateQueries({ queryKey: ['platform-admin-overview'] })
    },
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Workspace status could not be changed'),
  })
  function changeStatus(tenant: PlatformTenant) {
    const status = tenant.status === 'active' ? 'suspended' : 'active'
    const message = status === 'suspended'
      ? `Suspend ${tenant.name}? Its members will lose access until it is reactivated.`
      : `Reactivate ${tenant.name} and restore access for its members?`
    if (tenant.status === 'closed' || !window.confirm(message)) return
    updateStatus.mutate({ id: tenant.id, status })
  }
  return (
    <section>
      <div className="page-heading">
        <div><p className="eyebrow">Platform accounts</p><h1>Workspaces</h1></div>
        <span className="count-pill">{tenants.data?.meta.total ?? 0} total</span>
      </div>
      <label className="platform-search"><Search size={16} /><input value={search} onChange={(event) => {
        setSearch(event.target.value)
        setPage(1)
      }}
        placeholder="Search workspace name or contact email" aria-label="Search workspaces" /></label>
      {(tenants.error || error) && <p className="form-error" role="alert">{error || tenants.error?.message}</p>}
      <div className="table-wrap">
        <table><thead><tr><th>Workspace</th><th>Contact</th><th>Members</th><th>Created</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>{tenants.data?.data.map((tenant) => <tr key={tenant.id}>
            <td className="primary-cell">{tenant.name}</td>
            <td>{tenant.contactEmail || '—'}</td>
            <td>{tenant.memberCount}</td>
            <td>{formatDate(tenant.createdAt)}</td>
            <td><span className={`status ${tenant.status}`}>{tenant.status}</span></td>
            <td>{tenant.status !== 'closed' && <button className="table-action"
              disabled={updateStatus.isPending} onClick={() => changeStatus(tenant)}>
              {tenant.status === 'active' ? 'Suspend' : 'Reactivate'}
            </button>}</td>
          </tr>)}</tbody>
        </table>
        {tenants.isLoading && <p className="table-empty">Loading workspaces…</p>}
        {!tenants.isLoading && !tenants.error && tenants.data?.data.length === 0 && <p className="table-empty">No workspaces match this search.</p>}
      </div>
      {tenants.data && <PlatformPagination meta={tenants.data.meta} onPageChange={setPage} />}
    </section>
  )
}

function PlatformUsersPage({ me }: { me: Me }) {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [error, setError] = useState('')
  const client = useQueryClient()
  const query = search.trim()
  const params = new URLSearchParams({ limit: String(pageSize), page: String(page) })
  if (query) params.set('q', query)
  const users = useQuery({
    queryKey: ['platform-admin-users', query, page],
    queryFn: () => api<Page<PlatformUser>>(`/api/v1/platform-admin/users?${params.toString()}`),
  })
  const updateStatus = useMutation({
    mutationFn: ({ id, status }: StatusUpdate) => api(`/api/v1/platform-admin/users/${id}/status`, {
      method: 'PATCH', body: JSON.stringify({ status }),
    }),
    onSuccess: () => {
      setError('')
      client.invalidateQueries({ queryKey: ['platform-admin-users'] })
      client.invalidateQueries({ queryKey: ['platform-admin-overview'] })
    },
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'User status could not be changed'),
  })
  function changeStatus(user: PlatformUser) {
    if (user.platformAdmin || user.id === me.user.id) return
    const status = user.status === 'active' ? 'disabled' : 'active'
    const message = status === 'disabled'
      ? `Disable ${user.name}'s account? Their active sessions will be revoked.`
      : `Re-enable ${user.name}'s account? They will need to sign in again.`
    if (!window.confirm(message)) return
    updateStatus.mutate({ id: user.id, status })
  }
  return (
    <section>
      <div className="page-heading">
        <div><p className="eyebrow">Platform accounts</p><h1>Users</h1></div>
        <span className="count-pill">{users.data?.meta.total ?? 0} total</span>
      </div>
      <label className="platform-search"><Search size={16} /><input value={search} onChange={(event) => {
        setSearch(event.target.value)
        setPage(1)
      }}
        placeholder="Search name or email" aria-label="Search users" /></label>
      {(users.error || error) && <p className="form-error" role="alert">{error || users.error?.message}</p>}
      <div className="table-wrap">
        <table><thead><tr><th>User</th><th>Email</th><th>Workspaces</th><th>Last sign-in</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>{users.data?.data.map((user) => <tr key={user.id}>
            <td className="primary-cell">{user.name}{user.platformAdmin && <span className="platform-admin-badge">EME admin</span>}</td>
            <td>{user.email}</td>
            <td>{user.workspaceCount}</td>
            <td>{formatDate(user.lastLoginAt)}</td>
            <td><span className={`status ${user.status}`}>{user.status}</span></td>
            <td>{user.platformAdmin ? <span className="muted">Protected</span> : <button className="table-action"
              disabled={updateStatus.isPending || user.id === me.user.id} onClick={() => changeStatus(user)}>
              {user.status === 'active' ? 'Disable' : 'Re-enable'}
            </button>}</td>
          </tr>)}</tbody>
        </table>
        {users.isLoading && <p className="table-empty">Loading users…</p>}
        {!users.isLoading && !users.error && users.data?.data.length === 0 && <p className="table-empty">No users match this search.</p>}
      </div>
      {users.data && <PlatformPagination meta={users.data.meta} onPageChange={setPage} />}
      <p className="platform-privacy-note"><Check size={16} /> Disabling a user revokes their active sessions. Configured EME administrators are protected.</p>
    </section>
  )
}

export default function PlatformAdminPortal({ me, onLogout }: {
  me: Me
  onLogout: () => void
}) {
  return <PlatformLayout me={me} onLogout={onLogout} />
}
