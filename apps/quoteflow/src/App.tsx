import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Building2, Check, CreditCard, Eye, EyeOff, FileText, LayoutDashboard, LockKeyhole, LogOut, Mail, Package, Pencil, Plus, Settings, Share2, ShieldCheck, UserRound, Users, X } from 'lucide-react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { apiRequest as api, downloadFile } from '@eme/api-client'
import { loginSchema, registerSchema } from '@eme/shared-validation'
import type { CatalogueItem, Customer, CustomerAddress, Me, Membership, Quotation, QuoteFlowDashboard, TenantBilling, TenantBillingPlan, TenantProfile, UserProfile } from '@eme/shared-types'
import PlatformAdminPortal from './PlatformAdmin'
import DemoPage from './Demo'
type Page<T> = { data: T[]; meta: { total: number; page: number; limit: number } }
type Invoice = {
  id: string; quotationId?: string; invoiceNumber: string; status: string
  customerSnapshot: { displayName: string }; currency: string; totalMinor: number
  amountPaidMinor: number; balanceDueMinor: number; issueDate: string
}

const money = (minor: number, currency = 'ZAR') =>
  new Intl.NumberFormat('en-ZA', { style: 'currency', currency }).format(minor / 100)
const copyrightYear = new Date().getFullYear()
const publicAsset = (path: string) => `${import.meta.env.BASE_URL}${path}`

function Shell({ children, me, tenant, onLogout }: {
  children: ReactNode; me: Me; tenant: Membership; onLogout: () => void
}) {
  const location = useLocation()
  const links = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/customers', label: 'Customers', icon: Users },
    { to: '/catalogue', label: 'Catalogue', icon: Package },
    { to: '/quotations', label: 'Quotations', icon: FileText },
    { to: '/invoices', label: 'Invoices', icon: FileText },
    ...(['owner', 'admin', 'manager', 'viewer'].includes(tenant.role)
      ? [{ to: '/billing', label: 'Billing', icon: CreditCard }]
      : []),
    { to: '/profile', label: 'Profile settings', icon: Settings },
  ]
  return (
    <div className="app-shell">
      <aside>
        <Link className="brand" to="/">
          <img className="brand-mark" src={publicAsset('favicon.svg')} alt="" />
          <span>EME QuoteFlow</span>
        </Link>
        <div className="tenant-name">{tenant.tenantName}</div>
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
      <main>{children}</main>
    </div>
  )
}

function Notice({ error }: { error: Error | null }) {
  return error ? <p className="form-error" role="alert">{error.message}</p> : null
}

function PasswordField({ name, label, autoComplete, minLength }: {
  name: string; label: string; autoComplete: string; minLength?: number
}) {
  const [visible, setVisible] = useState(false)
  const inputId = `${name}-password-input`
  const action = visible ? 'Hide' : 'Show'
  const Icon = visible ? EyeOff : Eye

  return (
    <div className="password-field">
      <label htmlFor={inputId}>{label}</label>
      <div className="password-input-wrap">
        <input
          id={inputId}
          name={name}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          minLength={minLength}
          required
        />
        <button
          className="password-visibility-toggle"
          type="button"
          aria-label={`${action} ${label.toLowerCase()}`}
          aria-controls={inputId}
          aria-pressed={visible}
          title={`${action} ${label.toLowerCase()}`}
          onClick={() => setVisible((current) => !current)}
        >
          <Icon size={17} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}

function EditModal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = `edit-dialog-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  function dismiss() {
    dialogRef.current?.close()
  }

  return createPortal(
    <dialog
      ref={dialogRef}
      className="edit-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault()
        dismiss()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) dismiss()
      }}
    >
      <header className="edit-dialog-header">
        <div><p className="eyebrow">Workspace record</p><h2 id={titleId}>{title}</h2></div>
        <button className="dialog-close" type="button" onClick={dismiss} aria-label="Close edit dialog"><X size={18} /></button>
      </header>
      {children}
    </dialog>,
    document.body,
  )
}

function PublicHeader() {
  return (
    <header className="public-header">
      <div className="public-header-inner">
        <Link to="/" className="public-logo-link" aria-label="QuoteFlow home">
          <img src={publicAsset('quoteflow-logo.svg')} alt="QuoteFlow by Established Media And Enterprises" />
        </Link>
        <nav className="public-nav" aria-label="Main navigation">
          <a href={`${import.meta.env.BASE_URL}#features`}>Features</a>
          <a href={`${import.meta.env.BASE_URL}#how-it-works`}>How it works</a>
        </nav>
        <div className="public-actions">
          <Link className="public-login" to="/demo">Explore demo</Link>
          <Link className="public-login" to="/login">Sign in</Link>
          <Link className="public-button" to="/register">Create workspace <ArrowRight size={16} /></Link>
        </div>
      </div>
    </header>
  )
}

function PublicFooter() {
  return (
    <footer className="public-footer">
      <div className="public-footer-inner">
        <Link to="/" className="footer-brand"><img src={publicAsset('favicon.svg')} alt="" /><span>QuoteFlow</span></Link>
        <p>An Established Media And Enterprises product.</p>
        <small>© {copyrightYear} Established Media And Enterprises</small>
      </div>
    </footer>
  )
}

function LandingPage() {
  return (
    <div className="public-site">
      <PublicHeader />
      <main className="landing-main">
        <section className="landing-hero">
          <div className="hero-copy">
            <p className="hero-kicker"><span /> QUOTEFLOW BY EME</p>
            <h1>Send clear quotations. <span>Stay on top of the work.</span></h1>
            <p className="hero-description">
              Keep customer details and reusable services together. Build quotations faster,
              turn accepted work into invoices, and track payments in one practical workspace.
            </p>
            <div className="hero-actions">
              <Link className="hero-primary" to="/register">Create your workspace <ArrowRight size={17} /></Link>
              <Link className="hero-secondary" to="/demo">Explore the demo</Link>
              <Link className="hero-secondary" to="/login">Sign in</Link>
            </div>
            <p className="hero-note"><Check size={15} /> Built for the everyday admin behind getting paid.</p>
          </div>
          <div className="hero-visual" aria-label="Illustrative preview of the QuoteFlow workspace">
            <div className="preview-glow" />
            <div className="preview-window">
              <div className="preview-topbar">
                <div className="preview-brand"><img src={publicAsset('favicon.svg')} alt="" /><span>QuoteFlow</span></div>
                <span className="preview-live"><i /> Workspace preview</span>
              </div>
              <div className="preview-content">
                <p className="preview-eyebrow">YOUR BUSINESS, AT A GLANCE</p>
                <h2>Documents that move work forward.</h2>
                <div className="preview-metrics">
                  <div><span>Customers</span><strong><Users size={15} /> Organised</strong></div>
                  <div><span>Catalogue</span><strong><Package size={15} /> Reusable</strong></div>
                </div>
                <div className="preview-quote">
                  <div className="preview-quote-icon"><FileText size={18} /></div>
                  <div className="preview-quote-copy"><small>QUOTATION WORKFLOW</small><strong>Draft → Accepted → Invoiced</strong></div>
                  <span className="preview-check"><Check size={15} /></span>
                </div>
                <div className="preview-lines"><span /><span /><span /></div>
              </div>
              <div className="preview-footer"><span>Simple tools. Clear records.</span><span>QuoteFlow <ArrowRight size={13} /></span></div>
            </div>
          </div>
        </section>

        <section className="landing-proof" aria-label="QuoteFlow capabilities">
          <span><Check size={15} /> Catalogue-linked quotation lines</span>
          <span><Share2 size={15} /> Shareable catalogue PDFs</span>
          <span><Check size={15} /> Accepted quote to invoice</span>
          <span><Check size={15} /> Payment records and PDFs</span>
        </section>

        <section className="landing-section" id="features">
          <div className="section-heading">
            <p className="eyebrow">The essentials, connected</p>
            <h2>Less retyping. A clearer view of every sale.</h2>
            <p>QuoteFlow brings the key steps of your customer document workflow into one place.</p>
          </div>
          <div className="feature-grid">
            <article className="feature-card">
              <span className="feature-icon teal"><Package size={20} /></span>
              <h3>Reuse your catalogue</h3>
              <p>Save products and services once, then add them to quotation lines with their descriptions, prices and tax rates.</p>
            </article>
            <article className="feature-card">
              <span className="feature-icon blue"><Share2 size={20} /></span>
              <h3>Share items clients can order</h3>
              <p>Choose specific items or your full active catalogue and download a polished PDF with your business contact details.</p>
            </article>
            <article className="feature-card">
              <span className="feature-icon blue"><FileText size={20} /></span>
              <h3>Move from quote to invoice</h3>
              <p>Prepare multi-line quotations, manage their status and create an invoice when a customer accepts.</p>
            </article>
            <article className="feature-card">
              <span className="feature-icon amber"><Check size={20} /></span>
              <h3>Keep payment records</h3>
              <p>Record partial or full invoice payments and download PDFs for your business documents.</p>
            </article>
          </div>
        </section>

        <section className="landing-section workflow-section" id="how-it-works">
          <div className="section-heading">
            <p className="eyebrow">A straightforward workflow</p>
            <h2>From customer request to payment record.</h2>
          </div>
          <div className="workflow-steps">
            <article><span>01</span><h3>Set up your customers and catalogue</h3><p>Keep customer records and commonly quoted items ready to use.</p></article>
            <article><span>02</span><h3>Prepare and send a quotation</h3><p>Choose catalogue items, adjust the details, and download a clean PDF.</p></article>
            <article><span>03</span><h3>Invoice accepted work</h3><p>Convert the accepted quotation, record payments, and follow the balance.</p></article>
          </div>
        </section>

        <section className="landing-cta">
          <div><p className="eyebrow">A more organised way to work</p><h2>Make your next quotation in QuoteFlow.</h2></div>
          <Link className="hero-primary" to="/register">Get started <ArrowRight size={17} /></Link>
        </section>
      </main>
      <PublicFooter />
    </div>
  )
}

function PdfDownload({ path, tenantId, filename, label = 'PDF', disabled = false }: {
  path: string
  tenantId: string
  filename: string
  label?: string
  disabled?: boolean
}) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function download() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const file = await downloadFile(path, tenantId)
      const url = URL.createObjectURL(file)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `${filename}.pdf`
      anchor.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Download failed')
    } finally {
      setBusy(false)
    }
  }
  return <><button className="table-action" disabled={disabled || busy} onClick={() => { void download() }}>
    {busy ? 'Preparing PDF…' : label}
  </button>{error && <span className="download-error" role="alert">{error}</span>}</>
}

const trendSeries = [
  { key: 'customers', label: 'New customers', color: 'var(--trend-customers)' },
  { key: 'quotations', label: 'Quotations created', color: 'var(--trend-quotations)' },
  { key: 'invoices', label: 'Invoices issued', color: 'var(--trend-invoices)' },
] as const

function TrendChart({ monthlyActivity }: { monthlyActivity: QuoteFlowDashboard['monthlyActivity'] }) {
  const width = 720
  const height = 250
  const padding = { top: 16, right: 12, bottom: 36, left: 36 }
  const plotWidth = width - padding.left - padding.right
  const plotHeight = height - padding.top - padding.bottom
  const maxValue = Math.max(1, ...monthlyActivity.flatMap((month) => [
    month.customers, month.quotations, month.invoices,
  ]))
  const axisMax = Math.max(4, Math.ceil(maxValue / 4) * 4)
  const x = (index: number) => padding.left + (plotWidth * index) / Math.max(monthlyActivity.length - 1, 1)
  const y = (value: number) => padding.top + plotHeight - (plotHeight * value) / axisMax
  const hasActivity = monthlyActivity.some((month) => month.customers + month.quotations + month.invoices > 0)
  const monthLabel = (month: string) => {
    const [year, number] = month.split('-').map(Number)
    return new Intl.DateTimeFormat('en-ZA', { month: 'short', timeZone: 'UTC' })
      .format(new Date(Date.UTC(year, number - 1, 1)))
  }

  return (
    <div className="trend-chart-wrap">
      {!hasActivity && <p className="chart-empty">New customer and document activity will appear here.</p>}
      <svg className="trend-chart" viewBox={`0 0 ${width} ${height}`} role="img"
        aria-label="Monthly customer, quotation and invoice counts for the last six months">
        {[0, 1, 2, 3, 4].map((step) => {
          const value = (axisMax * (4 - step)) / 4
          const position = y(value)
          return <g key={step}>
            <line x1={padding.left} x2={width - padding.right} y1={position} y2={position} className="chart-gridline" />
            <text x={padding.left - 10} y={position + 4} textAnchor="end" className="chart-axis-label">{Math.round(value)}</text>
          </g>
        })}
        {trendSeries.map((series) => {
          const path = monthlyActivity.map((month, index) =>
            `${index === 0 ? 'M' : 'L'} ${x(index)} ${y(month[series.key])}`,
          ).join(' ')
          return <g key={series.key}>
            <path d={path} fill="none" stroke={series.color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            {monthlyActivity.map((month, index) => <circle key={month.month} cx={x(index)} cy={y(month[series.key])}
              r="4" fill={series.color}>
              <title>{`${monthLabel(month.month)} · ${series.label}: ${month[series.key]}`}</title>
            </circle>)}
          </g>
        })}
        {monthlyActivity.map((month, index) => <text key={month.month} x={x(index)} y={height - 10}
          textAnchor="middle" className="chart-axis-label">{monthLabel(month.month)}</text>)}
      </svg>
      <div className="trend-legend">
        {trendSeries.map((series) => <span key={series.key}><i style={{ backgroundColor: series.color }} />{series.label}</span>)}
      </div>
    </div>
  )
}

function Dashboard({ tenantId }: { tenantId: string }) {
  const dashboard = useQuery({
    queryKey: ['dashboard', tenantId],
    queryFn: () => api<{ data: QuoteFlowDashboard }>('/api/v1/quoteflow/dashboard', {}, tenantId),
  })
  const data = dashboard.data?.data
  const funnel = data?.quotationFunnel
  const currentMonth = data?.monthlyActivity[data.monthlyActivity.length - 1]
  const conversionRate = funnel ? `${(funnel.conversionRateBps / 100).toFixed(1)}%` : '—'
  const activityIcon = (category: QuoteFlowDashboard['recentActivity'][number]['category']) => {
    if (category === 'customer') return Users
    if (category === 'invoice' || category === 'payment') return Check
    return FileText
  }
  return (
    <section>
      <div className="page-heading"><div><p className="eyebrow">Workspace overview</p><h1>Dashboard</h1></div></div>
      <Notice error={dashboard.error} />
      <div className="metric-grid dashboard-metrics">
        <article>
          <div className="dashboard-metric-label"><Users size={16} /><span>Customers</span></div>
          <strong>{data?.customerCount ?? '—'}</strong>
          <small>{currentMonth?.customers ?? '—'} added this month</small>
        </article>
        <article>
          <div className="dashboard-metric-label"><Package size={16} /><span>Catalogue items</span></div>
          <strong>{data?.catalogueItemCount ?? '—'}</strong>
          <small>Active items available</small>
        </article>
        <article>
          <div className="dashboard-metric-label"><FileText size={16} /><span>Quotations</span></div>
          <strong>{data?.quotationCount ?? '—'}</strong>
          <small>{funnel ? `${funnel.acceptedCount} accepted of ${funnel.sentCount} sent` : 'Loading progress'}</small>
        </article>
        <article>
          <div className="dashboard-metric-label"><Check size={16} /><span>Invoices</span></div>
          <strong>{data?.invoiceCount ?? '—'}</strong>
          <small>{funnel ? `${funnel.invoicedCount} from accepted quotes` : 'Loading conversion'}</small>
        </article>
        {data?.amountInvoicedMinor !== undefined && <>
          <article>
            <div className="dashboard-metric-label"><FileText size={16} /><span>Invoiced</span></div>
            <strong className="money-metric">{money(data.amountInvoicedMinor)}</strong>
            <small>All non-void invoices</small>
          </article>
          <article>
            <div className="dashboard-metric-label"><Check size={16} /><span>Collected</span></div>
            <strong className="money-metric">{money(data.amountCollectedMinor ?? 0)}</strong>
            <small>Payments recorded</small>
          </article>
          <article>
            <div className="dashboard-metric-label"><FileText size={16} /><span>Outstanding</span></div>
            <strong className="money-metric">{money(data.balanceDueMinor ?? 0)}</strong>
            <small>Balance due</small>
          </article>
        </>}
      </div>
      <div className="dashboard-grid">
        <section className="dashboard-panel trend-panel">
          <div className="dashboard-panel-heading">
            <div><p className="eyebrow">The last six months</p><h2>Business activity</h2></div>
            <span className="panel-tag">Monthly</span>
          </div>
          <TrendChart monthlyActivity={data?.monthlyActivity ?? []} />
        </section>
        <section className="dashboard-panel conversion-panel">
          <div className="dashboard-panel-heading">
            <div><p className="eyebrow">Sales progress</p><h2>Quote to invoice</h2></div>
          </div>
          <div className="conversion-score">
            <strong>{conversionRate}</strong>
            <span>of accepted quotations invoiced</span>
          </div>
          <div className="conversion-stages">
            <div><span>Draft quotations</span><strong>{funnel?.draftCount ?? '—'}</strong></div>
            <div><span>Sent or completed</span><strong>{funnel?.sentCount ?? '—'}</strong></div>
            <div><span>Accepted</span><strong>{funnel?.acceptedCount ?? '—'}</strong></div>
            <div><span>Converted to invoice</span><strong>{funnel?.invoicedCount ?? '—'}</strong></div>
          </div>
          <p className="conversion-note">Conversion is accepted quotations with a non-void invoice, divided by all accepted quotations.</p>
        </section>
      </div>
      <section className="dashboard-panel activity-panel">
        <div className="dashboard-panel-heading">
          <div><p className="eyebrow">A useful history</p><h2>Recent activity</h2></div>
          <span className="panel-tag">Latest {data?.recentActivity.length ?? 0}</span>
        </div>
        {data?.recentActivity.length ? <ol className="activity-list">
          {data.recentActivity.map((activity) => {
            const Icon = activityIcon(activity.category)
            return <li key={activity.id}>
              <span className={`activity-icon activity-${activity.category}`}><Icon size={16} /></span>
              <div className="activity-copy">
                <strong>{activity.title}</strong>
                <span>{activity.description}</span>
                <small>{activity.actorName ? `By ${activity.actorName} · ` : ''}{new Intl.DateTimeFormat('en-ZA', {
                  dateStyle: 'medium', timeStyle: 'short',
                }).format(new Date(activity.occurredAt))}</small>
              </div>
              {activity.amountMinor !== undefined && <strong className="activity-amount">
                {money(activity.amountMinor, activity.currency ?? 'ZAR')}
              </strong>}
            </li>
          })}
        </ol> : <p className="activity-empty">
          {dashboard.isLoading ? 'Loading activity…' : 'Customer and document events will appear here as your business uses QuoteFlow.'}
        </p>}
      </section>
    </section>
  )
}

function readAddress(form: FormData, prefix: string, includeEmpty = false): CustomerAddress | undefined {
  const fields = ['line1', 'line2', 'city', 'province', 'postalCode', 'country'] as const
  const address: CustomerAddress = {}
  for (const field of fields) {
    const value = String(form.get(`${prefix}.${field}`) ?? '').trim()
    if (value) address[field] = value
  }
  return Object.keys(address).length || includeEmpty ? address : undefined
}

function AddressFields({ prefix, title, value }: {
  prefix: string
  title: string
  value?: CustomerAddress
}) {
  return <fieldset className="address-fields">
    <legend>{title}</legend>
    <div className="form-grid">
      <label>Address line 1<input name={`${prefix}.line1`} defaultValue={value?.line1 ?? ''} maxLength={160} /></label>
      <label>Address line 2<input name={`${prefix}.line2`} defaultValue={value?.line2 ?? ''} maxLength={160} /></label>
      <label>City / town<input name={`${prefix}.city`} defaultValue={value?.city ?? ''} maxLength={100} /></label>
      <label>Province<input name={`${prefix}.province`} defaultValue={value?.province ?? ''} maxLength={100} /></label>
      <label>Postal code<input name={`${prefix}.postalCode`} defaultValue={value?.postalCode ?? ''} maxLength={20} /></label>
      <label>Country<input name={`${prefix}.country`} defaultValue={value?.country ?? ''} maxLength={100} /></label>
    </div>
  </fieldset>
}

function CustomersPage({ tenantId }: { tenantId: string }) {
  const client = useQueryClient()
  const [error, setError] = useState<Error | null>(null)
  const customers = useQuery({
    queryKey: ['customers', tenantId],
    queryFn: () => api<Page<Customer>>('/api/v1/quoteflow/customers?limit=100', {}, tenantId),
  })
  const create = useMutation({
    mutationFn: (body: object) => api('/api/v1/quoteflow/customers', { method: 'POST', body: JSON.stringify(body) }, tenantId),
    onSuccess: () => {
      setError(null)
      client.invalidateQueries({ queryKey: ['customers', tenantId] })
      client.invalidateQueries({ queryKey: ['dashboard', tenantId] })
    },
    onError: (e) => setError(e instanceof Error ? e : new Error('Could not create customer')),
  })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(event.currentTarget)
    create.mutate({
      customerType: form.get('customerType'),
      displayName: form.get('displayName'),
      legalName: form.get('legalName') || undefined,
      email: form.get('email') || undefined,
      phone: form.get('phone') || undefined,
      billingAddress: readAddress(form, 'billingAddress'),
      deliveryAddress: readAddress(form, 'deliveryAddress'),
    }, { onSuccess: () => formElement.reset() })
  }
  return (
    <section>
      <div className="page-heading"><div><p className="eyebrow">Directory</p><h1>Customers</h1></div><span className="count-pill">{customers.data?.meta.total ?? 0} total</span></div>
      <form className="create-form" onSubmit={submit}>
        <h2><Plus size={18} /> Add customer</h2>
        <div className="form-grid">
          <label>Name<input name="displayName" required maxLength={160} placeholder="Customer or business name" /></label>
          <label>Type<select name="customerType"><option value="business">Business</option><option value="individual">Individual</option></select></label>
          <label>Email<input name="email" type="email" /></label>
          <label>Phone<input name="phone" type="tel" /></label>
          <label>Legal name (optional)<input name="legalName" maxLength={160} /></label>
        </div>
        <details className="customer-extra-fields">
          <summary>Add billing and delivery addresses</summary>
          <AddressFields prefix="billingAddress" title="Billing address" />
          <AddressFields prefix="deliveryAddress" title="Delivery address" />
        </details>
        <div className="form-actions"><Notice error={error} /><button disabled={create.isPending}>{create.isPending ? 'Saving…' : 'Add customer'}</button></div>
      </form>
      <DataError error={customers.error} />
      <div className="table-wrap"><table><thead><tr><th>Name</th><th>Type</th><th>Email</th><th>Phone</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>{customers.data?.data.map((customer) => <CustomerRow customer={customer} tenantId={tenantId} key={customer.id} />)}</tbody></table>
        {customers.isLoading && <p className="table-empty">Loading customers…</p>}
        {!customers.isLoading && !customers.error && customers.data?.data.length === 0 && <p className="table-empty">No customers yet. Add your first customer above.</p>}
      </div>
    </section>
  )
}

function CustomerRow({ customer, tenantId }: { customer: Customer; tenantId: string }) {
  const client = useQueryClient()
  const [error, setError] = useState<Error | null>(null)
  const [isEditing, setIsEditing] = useState(false)
  const update = useMutation({
    mutationFn: (body: object) => api(`/api/v1/quoteflow/customers/${customer.id}`, { method: 'PATCH', body: JSON.stringify(body) }, tenantId),
    onSuccess: () => {
      setError(null)
      setIsEditing(false)
      client.invalidateQueries({ queryKey: ['customers', tenantId] })
      client.invalidateQueries({ queryKey: ['dashboard', tenantId] })
    },
    onError: (e) => setError(e instanceof Error ? e : new Error('Could not update customer')),
  })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    update.mutate({
      displayName: form.get('displayName'),
      customerType: form.get('customerType'),
      email: String(form.get('email') ?? ''),
      phone: form.get('phone') || undefined,
      legalName: String(form.get('legalName') ?? ''),
      billingAddress: readAddress(form, 'billingAddress', true),
      deliveryAddress: readAddress(form, 'deliveryAddress', true),
    })
  }
  return (
    <>
      <tr>
        <td className="primary-cell">{customer.displayName}{customer.legalName && <small className="customer-table-sub">{customer.legalName}</small>}</td><td>{customer.customerType}</td><td>{customer.email || '—'}</td><td>{customer.phone || '—'}</td>
        <td><span className="status">{customer.status}</span></td>
        <td className="row-actions">
          <button className="table-action edit-action" type="button" onClick={() => { setError(null); setIsEditing(true) }}><Pencil size={13} /> Edit</button>
          <button className="table-action" type="button" onClick={() => update.mutate({ status: customer.status === 'active' ? 'archived' : 'active' })}>
            {customer.status === 'active' ? 'Archive' : 'Restore'}
          </button>
        </td>
      </tr>
      {isEditing && <EditModal title="Edit customer" onClose={() => setIsEditing(false)}>
        <form className="modal-form customer-modal-form" onSubmit={submit}>
          <label>Name<input name="displayName" autoFocus defaultValue={customer.displayName} required maxLength={160} /></label>
          <label>Type<select name="customerType" defaultValue={customer.customerType}><option value="business">Business</option><option value="individual">Individual</option></select></label>
          <label>Email<input name="email" type="email" defaultValue={customer.email ?? ''} /></label>
          <label>Phone<input name="phone" type="tel" defaultValue={customer.phone ?? ''} /></label>
          <label>Legal name<input name="legalName" defaultValue={customer.legalName ?? ''} maxLength={160} /></label>
          <AddressFields prefix="billingAddress" title="Billing address" value={customer.billingAddress} />
          <AddressFields prefix="deliveryAddress" title="Delivery address" value={customer.deliveryAddress} />
          <Notice error={error} />
          <div className="modal-actions">
            <button className="modal-secondary" type="button" onClick={() => setIsEditing(false)}>Cancel</button>
            <button type="submit" disabled={update.isPending}>{update.isPending ? 'Saving…' : 'Save changes'}</button>
          </div>
        </form>
      </EditModal>}
    </>
  )
}

function CataloguePage({ tenantId }: { tenantId: string }) {
  const client = useQueryClient()
  const [error, setError] = useState<Error | null>(null)
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([])
  const [page, setPage] = useState(1)
  const items = useQuery({
    queryKey: ['catalogue', tenantId, page],
    queryFn: () => api<Page<CatalogueItem>>(`/api/v1/quoteflow/catalogue/items?page=${page}&limit=100`, {}, tenantId),
  })
  const activeItems = items.data?.data.filter((item) => item.status === 'active') ?? []
  const allVisibleSelected = activeItems.length > 0
    && activeItems.every((item) => selectedItemIds.includes(item.id))
  const canSelectAllVisible = activeItems.filter((item) => !selectedItemIds.includes(item.id)).length
    <= 500 - selectedItemIds.length
  const selectionParams = new URLSearchParams({ ids: selectedItemIds.join(',') })
  const sharePdfPath = '/api/v1/quoteflow/catalogue/items/share-pdf'
  const create = useMutation({
    mutationFn: (body: object) => api('/api/v1/quoteflow/catalogue/items', { method: 'POST', body: JSON.stringify(body) }, tenantId),
    onSuccess: () => {
      setError(null)
      client.invalidateQueries({ queryKey: ['catalogue', tenantId] })
      client.invalidateQueries({ queryKey: ['dashboard', tenantId] })
    },
    onError: (e) => setError(e instanceof Error ? e : new Error('Could not create catalogue item')),
  })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(event.currentTarget)
    create.mutate({
      itemType: form.get('itemType'),
      name: form.get('name'),
      code: form.get('code') || undefined,
      unit: form.get('unit') || undefined,
      unitPriceMinor: Math.round(Number(form.get('price')) * 100),
      currency: 'ZAR',
    }, { onSuccess: () => formElement.reset() })
  }
  return (
    <section>
      <div className="page-heading"><div><p className="eyebrow">Reusable items</p><h1>Catalogue</h1></div><span className="count-pill">{items.data?.meta.total ?? 0} total</span></div>
      <form className="create-form" onSubmit={submit}>
        <h2><Plus size={18} /> Add catalogue item</h2>
        <div className="form-grid">
          <label>Name<input name="name" required maxLength={160} placeholder="e.g. Consultation" /></label>
          <label>Type<select name="itemType"><option value="service">Service</option><option value="product">Product</option></select></label>
          <label>Code<input name="code" maxLength={60} placeholder="Optional" /></label>
          <label>Unit<input name="unit" maxLength={30} placeholder="e.g. hour, each" /></label>
          <label>Unit price (ZAR)<input name="price" type="number" min="0" step="0.01" required /></label>
        </div>
        <div className="form-actions"><Notice error={error} /><button disabled={create.isPending}>{create.isPending ? 'Saving…' : 'Add item'}</button></div>
      </form>
      <DataError error={items.error} />
      <div className="catalogue-share-toolbar">
        <label><input type="checkbox" checked={allVisibleSelected}
          aria-label="Select all active catalogue items on this page"
          onChange={() => setSelectedItemIds((current) => allVisibleSelected
            ? current.filter((id) => !activeItems.some((item) => item.id === id))
            : [...new Set([...current, ...activeItems.map((item) => item.id)])])}
          disabled={!activeItems.length || (!allVisibleSelected && !canSelectAllVisible)} />
          Select all active items on this page
        </label>
        <div>
          <PdfDownload path={`${sharePdfPath}?${selectionParams.toString()}`} tenantId={tenantId}
            filename="quoteflow-selected-catalogue" label={`Download selected PDF (${selectedItemIds.length})`}
            disabled={!selectedItemIds.length} />
          <PdfDownload path={sharePdfPath} tenantId={tenantId} filename="quoteflow-catalogue"
            label="Download all active items" disabled={!items.data?.meta.total && !items.isLoading} />
        </div>
      </div>
      <p className="catalogue-share-note">Select up to 500 items across pages. PDFs include your business contact details and ordering instructions; attach the downloaded file to an email or message for your clients.</p>
      <div className="table-wrap"><table><thead><tr><th aria-label="Select item" /><th>Name</th><th>Code</th><th>Type</th><th>Unit</th><th>Unit price</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>{items.data?.data.map((item) => <CatalogueRow item={item} tenantId={tenantId}
          selected={selectedItemIds.includes(item.id)}
          selectionLimitReached={selectedItemIds.length >= 500}
          onSelect={(id) => setSelectedItemIds((current) => current.includes(id)
            ? current.filter((selectedId) => selectedId !== id)
            : [...current, id])}
          onDeselect={(id) => setSelectedItemIds((current) => current.filter((selectedId) => selectedId !== id))}
          key={item.id} />)}</tbody></table>
        {items.isLoading && <p className="table-empty">Loading catalogue…</p>}
        {!items.isLoading && !items.error && items.data?.data.length === 0 && <p className="table-empty">No items yet. Add a reusable product or service above.</p>}
      </div>
      {items.data && items.data.meta.total > items.data.meta.limit && <div className="platform-pagination">
        <span>Page {page} of {Math.ceil(items.data.meta.total / items.data.meta.limit)} · Selected items stay selected across pages</span>
        <div>
          <button className="table-action" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Previous</button>
          <button className="table-action" disabled={page * items.data.meta.limit >= items.data.meta.total}
            onClick={() => setPage((current) => current + 1)}>Next</button>
        </div>
      </div>}
    </section>
  )
}

function CatalogueRow({ item, tenantId, selected, selectionLimitReached, onSelect, onDeselect }: {
  item: CatalogueItem
  tenantId: string
  selected: boolean
  selectionLimitReached: boolean
  onSelect: (id: string) => void
  onDeselect: (id: string) => void
}) {
  const client = useQueryClient()
  const [error, setError] = useState<Error | null>(null)
  const [isEditing, setIsEditing] = useState(false)
  const update = useMutation({
    mutationFn: (body: object) => api<{ data: CatalogueItem }>(`/api/v1/quoteflow/catalogue/items/${item.id}`, { method: 'PATCH', body: JSON.stringify(body) }, tenantId),
    onSuccess: (response) => {
      setError(null)
      setIsEditing(false)
      if (response.data.status !== 'active') onDeselect(item.id)
      client.invalidateQueries({ queryKey: ['catalogue', tenantId] })
      client.invalidateQueries({ queryKey: ['dashboard', tenantId] })
    },
    onError: (e) => setError(e instanceof Error ? e : new Error('Could not update catalogue item')),
  })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    update.mutate({
      itemType: form.get('itemType'),
      name: form.get('name'),
      code: form.get('code') || undefined,
      unit: form.get('unit') || undefined,
      unitPriceMinor: Math.round(Number(form.get('price')) * 100),
    })
  }
  return (
    <>
      <tr>
        <td className="catalogue-select-cell"><input type="checkbox" aria-label={`Select ${item.name} for catalogue PDF`}
          checked={selected} disabled={item.status !== 'active' || (!selected && selectionLimitReached)}
          onChange={() => onSelect(item.id)} /></td>
        <td className="primary-cell">{item.name}</td><td>{item.code || '—'}</td><td>{item.itemType}</td><td>{item.unit || '—'}</td><td>{money(item.unitPriceMinor, item.currency)}</td><td><span className="status">{item.status}</span></td>
        <td className="row-actions">
          <button className="table-action edit-action" type="button" onClick={() => { setError(null); setIsEditing(true) }}><Pencil size={13} /> Edit</button>
          <button className="table-action" type="button" onClick={() => update.mutate({ status: item.status === 'active' ? 'archived' : 'active' })}>
            {item.status === 'active' ? 'Archive' : 'Restore'}
          </button>
        </td>
      </tr>
      {isEditing && <EditModal title="Edit catalogue item" onClose={() => setIsEditing(false)}>
        <form className="modal-form" onSubmit={submit}>
          <label>Name<input name="name" autoFocus defaultValue={item.name} required maxLength={160} /></label>
          <label>Type<select name="itemType" defaultValue={item.itemType}><option value="service">Service</option><option value="product">Product</option></select></label>
          <label>Code<input name="code" defaultValue={item.code ?? ''} maxLength={60} /></label>
          <label>Unit<input name="unit" defaultValue={item.unit ?? ''} maxLength={30} /></label>
          <label>Price ({item.currency})<input name="price" type="number" min="0" step="0.01" defaultValue={(item.unitPriceMinor / 100).toFixed(2)} required /></label>
          <Notice error={error} />
          <div className="modal-actions">
            <button className="modal-secondary" type="button" onClick={() => setIsEditing(false)}>Cancel</button>
            <button type="submit" disabled={update.isPending}>{update.isPending ? 'Saving…' : 'Save changes'}</button>
          </div>
        </form>
      </EditModal>}
    </>
  )
}

type QuotationDetail = {
  id: string
  customerId: string
  currency: string
  notes?: string
  documentDiscountMinor: number
  lines: Array<{
    catalogueItemId?: string | null
    description: string
    quantity: number
    unitPriceMinor: number
    discountMinor: number
    taxRateBps: number
  }>
}
type QuoteLineDraft = {
  catalogueItemId?: string
  description: string
  quantity: string
  unitPrice: string
  discount: string
  taxRate: string
}

function QuoteDraftForm({ customers, catalogue, catalogueLoading, catalogueError, initial, error, saving, onSave, onCancel }: {
  customers: Customer[]
  catalogue: CatalogueItem[]
  catalogueLoading: boolean
  catalogueError: Error | null
  initial?: QuotationDetail
  error: Error | null
  saving: boolean
  onSave: (body: object) => void
  onCancel: () => void
}) {
  const [lines, setLines] = useState<QuoteLineDraft[]>(() => initial?.lines.map((line) => ({
    catalogueItemId: line.catalogueItemId ?? undefined,
    description: line.description,
    quantity: String(line.quantity),
    unitPrice: (line.unitPriceMinor / 100).toFixed(2),
    discount: (line.discountMinor / 100).toFixed(2),
    taxRate: ((line.taxRateBps ?? 0) / 100).toFixed(2),
  })) ?? [{ description: '', quantity: '1', unitPrice: '', discount: '0', taxRate: '0' }])
  const currency = initial?.currency ?? 'ZAR'
  const linkedItemIds = new Set(initial?.lines.map((line) => line.catalogueItemId).filter(Boolean))
  const selectableCatalogue = catalogue.filter((item) =>
    item.currency === currency && (item.status === 'active' || linkedItemIds.has(item.id)))

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    onSave({
      customerId: form.get('customerId'),
      notes: form.get('notes') || undefined,
      discountMinor: Math.round(Number(form.get('documentDiscount')) * 100),
      lines: lines.map((line) => ({
        ...(line.catalogueItemId ? { catalogueItemId: line.catalogueItemId } : {}),
        description: line.description,
        quantity: Number(line.quantity),
        unitPriceMinor: Math.round(Number(line.unitPrice) * 100),
        discountMinor: Math.round(Number(line.discount) * 100),
        taxRateBps: Math.round(Number(line.taxRate) * 100),
      })),
    })
  }

  function updateLine(index: number, patch: Partial<QuoteLineDraft>) {
    setLines((current) => current.map((line, lineIndex) => lineIndex === index ? { ...line, ...patch } : line))
  }

  function selectCatalogueItem(index: number, itemId: string) {
    if (!itemId) {
      updateLine(index, { catalogueItemId: undefined })
      return
    }
    const item = selectableCatalogue.find((candidate) => candidate.id === itemId)
    if (!item) return
    updateLine(index, {
      catalogueItemId: item.id,
      description: item.description?.trim() || item.name,
      unitPrice: (item.unitPriceMinor / 100).toFixed(2),
      taxRate: ((item.taxRateBps ?? 0) / 100).toFixed(2),
    })
  }

  return (
    <form className="create-form" onSubmit={submit}>
      <h2><Plus size={18} /> {initial ? 'Edit draft quotation' : 'Create quotation'}</h2>
      {customers.length === 0 && <p className="hint">Add a customer before creating a quotation.</p>}
      {catalogueLoading && <p className="muted">Loading catalogue items…</p>}
      {catalogueError && <p className="hint">Catalogue items could not be loaded. You can still add custom lines.</p>}
      <div className="form-grid">
        <label>Customer<select name="customerId" required disabled={!customers.length} defaultValue={initial?.customerId}>
          {customers.map((customer) => <option value={customer.id} key={customer.id}>{customer.displayName}</option>)}
        </select></label>
        <label>Document discount ({currency})<input name="documentDiscount" type="number" min="0" step="0.01"
          defaultValue={((initial?.documentDiscountMinor ?? 0) / 100).toFixed(2)} /></label>
        <label>Notes<input name="notes" maxLength={4000} defaultValue={initial?.notes ?? ''} /></label>
      </div>
      <div className="quotation-lines">
        {lines.map((line, index) => (
          <div className="quotation-line" key={index}>
            <label>Catalogue item<select value={line.catalogueItemId ?? ''} onChange={(event) => selectCatalogueItem(index, event.target.value)}>
              <option value="">Custom line item</option>
              {selectableCatalogue.map((item) => <option value={item.id} key={item.id}>
                {item.name}{item.unit ? ` · ${item.unit}` : ''}{item.code ? ` · ${item.code}` : ''} — {money(item.unitPriceMinor, item.currency)}{item.status === 'archived' ? ' (archived)' : ''}
              </option>)}
            </select></label>
            <label>Description<input value={line.description} onChange={(event) => updateLine(index, { description: event.target.value })} required maxLength={2000} /></label>
            <label>Quantity<input value={line.quantity} onChange={(event) => updateLine(index, { quantity: event.target.value })} type="number" min="0.0001" step="0.0001" required /></label>
            <label>Unit price ({currency})<input value={line.unitPrice} onChange={(event) => updateLine(index, { unitPrice: event.target.value })} type="number" min="0" step="0.01" required /></label>
            <label>Line discount ({currency})<input value={line.discount} onChange={(event) => updateLine(index, { discount: event.target.value })} type="number" min="0" step="0.01" required /></label>
            <label>Tax rate (%)<input value={line.taxRate} onChange={(event) => updateLine(index, { taxRate: event.target.value })} type="number" min="0" max="1000" step="0.01" required /></label>
            {line.catalogueItemId && <span className="line-item-note">
              {catalogue.find((item) => item.id === line.catalogueItemId)?.unit
                ? `Unit: ${catalogue.find((item) => item.id === line.catalogueItemId)?.unit}`
                : 'Linked to catalogue; this quotation keeps its own price snapshot.'}
            </span>}
            {lines.length > 1 && <button className="table-action" type="button" onClick={() => setLines((current) => current.filter((_, lineIndex) => lineIndex !== index))}>Remove line</button>}
          </div>
        ))}
        <button className="table-action" type="button" onClick={() => setLines((current) => [...current, {
          description: '', quantity: '1', unitPrice: '', discount: '0', taxRate: '0',
        }])}>Add line</button>
      </div>
      <div className="form-actions"><Notice error={error} />
        {initial && <button className="table-action" type="button" onClick={onCancel}>Cancel</button>}
        <button disabled={saving || !customers.length}>{saving ? 'Saving…' : initial ? 'Save draft' : 'Create draft'}</button>
      </div>
    </form>
  )
}

function QuotationsPage({ tenantId }: { tenantId: string }) {
  const client = useQueryClient()
  const [error, setError] = useState<Error | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formVersion, setFormVersion] = useState(0)
  const customers = useQuery({
    queryKey: ['customers', tenantId],
    queryFn: () => api<Page<Customer>>('/api/v1/quoteflow/customers?limit=100', {}, tenantId),
  })
  const catalogue = useQuery({
    queryKey: ['catalogue', tenantId],
    queryFn: () => api<Page<CatalogueItem>>('/api/v1/quoteflow/catalogue/items?limit=100', {}, tenantId),
  })
  const quotations = useQuery({
    queryKey: ['quotations', tenantId],
    queryFn: () => api<Page<Quotation>>('/api/v1/quoteflow/quotations?limit=100', {}, tenantId),
  })
  const invoices = useQuery({
    queryKey: ['invoices', tenantId],
    queryFn: () => api<Page<Invoice>>('/api/v1/quoteflow/invoices?limit=100', {}, tenantId),
  })
  const editDetail = useQuery({
    queryKey: ['quotation-detail', tenantId, editingId],
    queryFn: () => api<{ data: QuotationDetail }>(`/api/v1/quoteflow/quotations/${editingId}`, {}, tenantId),
    enabled: Boolean(editingId),
  })
  const save = useMutation({
    mutationFn: ({ id, body }: { id?: string; body: object }) => api(`/api/v1/quoteflow/quotations${id ? `/${id}` : ''}`, {
      method: id ? 'PATCH' : 'POST', body: JSON.stringify(body),
    }, tenantId),
    onSuccess: (_data, variables) => {
      setError(null)
      setEditingId(null)
      setFormVersion((version) => version + 1)
      client.invalidateQueries({ queryKey: ['quotations', tenantId] })
      if (variables.id) client.invalidateQueries({ queryKey: ['quotation-detail', tenantId, variables.id] })
      client.invalidateQueries({ queryKey: ['dashboard', tenantId] })
    },
    onError: (e) => setError(e instanceof Error ? e : new Error('Could not save quotation')),
  })
  const transition = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'sent' | 'accepted' }) => api(`/api/v1/quoteflow/quotations/${id}/status`, {
      method: 'PATCH', body: JSON.stringify({ status }),
    }, tenantId),
    onSuccess: () => {
      setError(null)
      client.invalidateQueries({ queryKey: ['quotations', tenantId] })
      client.invalidateQueries({ queryKey: ['dashboard', tenantId] })
    },
    onError: (e) => setError(e instanceof Error ? e : new Error('Could not update quotation status')),
  })
  const activeCustomers = (customers.data?.data ?? []).filter((customer) =>
    customer.status === 'active' || customer.id === editDetail.data?.data.customerId)
  return (
    <section>
      <div className="page-heading"><div><p className="eyebrow">Sales documents</p><h1>Quotations</h1></div><span className="count-pill">{quotations.data?.meta.total ?? 0} total</span></div>
      {editingId && editDetail.isLoading && <p className="hint">Loading draft quotation…</p>}
      {editingId && editDetail.error && <Notice error={editDetail.error} />}
      {(!editingId || editDetail.data) && <QuoteDraftForm
        key={`${editingId ?? 'new'}:${Boolean(editDetail.data)}:${formVersion}`}
        customers={activeCustomers}
        catalogue={catalogue.data?.data ?? []}
        catalogueLoading={catalogue.isLoading}
        catalogueError={catalogue.error}
        initial={editDetail.data?.data}
        error={error ?? customers.error}
        saving={save.isPending}
        onSave={(body) => save.mutate({ id: editingId ?? undefined, body })}
        onCancel={() => { setEditingId(null); setError(null) }}
      />}
      <DataError error={error ?? quotations.error ?? invoices.error} />
      <div className="table-wrap"><table><thead><tr><th>Number</th><th>Customer</th><th>Issued</th><th>Status</th><th>Total</th><th>Action</th><th>Document</th></tr></thead>
        <tbody>{quotations.data?.data.map((quote) => <tr key={quote.id}>
          <td className="primary-cell">{quote.quotationNumber}</td><td>{quote.customerSnapshot.displayName}</td><td>{new Date(quote.issueDate).toLocaleDateString('en-ZA')}</td><td><span className={`status ${quote.status}`}>{quote.status}</span></td><td>{money(quote.totalMinor, quote.currency)}</td>
          <td>{quote.status === 'draft' && <><button className="table-action" disabled={save.isPending} onClick={() => { setError(null); setEditingId(quote.id) }}>Edit</button><button className="table-action" disabled={save.isPending} onClick={() => transition.mutate({ id: quote.id, status: 'sent' })}>Mark sent</button></>}
            {quote.status === 'sent' && <button className="table-action" disabled={save.isPending} onClick={() => transition.mutate({ id: quote.id, status: 'accepted' })}>Mark accepted</button>}
            {quote.status === 'accepted' && !invoices.data?.data.some((invoice) => invoice.quotationId === quote.id) && <span className="muted">Ready to invoice</span>}
            {invoices.data?.data.some((invoice) => invoice.quotationId === quote.id) && <span className="muted">Invoiced</span>}
          </td>
          <td><PdfDownload path={`/api/v1/quoteflow/quotations/${quote.id}/pdf`} tenantId={tenantId} filename={quote.quotationNumber} /></td>
        </tr>)}</tbody></table>
        {quotations.isLoading && <p className="table-empty">Loading quotations…</p>}
        {!quotations.isLoading && !quotations.error && quotations.data?.data.length === 0 && <p className="table-empty">No quotations yet. Create your first draft above.</p>}
      </div>
    </section>
  )
}

function InvoicesPage({ tenantId }: { tenantId: string }) {
  const client = useQueryClient()
  const [error, setError] = useState<Error | null>(null)
  const invoices = useQuery({
    queryKey: ['invoices', tenantId],
    queryFn: () => api<Page<Invoice>>('/api/v1/quoteflow/invoices?limit=100', {}, tenantId),
  })
  const acceptedQuotes = useQuery({
    queryKey: ['accepted-quotations', tenantId],
    queryFn: () => api<Page<Quotation>>('/api/v1/quoteflow/quotations?limit=100&status=accepted', {}, tenantId),
  })
  const createInvoice = useMutation({
    mutationFn: (quotationId: string) => api('/api/v1/quoteflow/invoices', {
      method: 'POST', body: JSON.stringify({ quotationId }),
    }, tenantId),
    onSuccess: () => {
      setError(null)
      client.invalidateQueries({ queryKey: ['invoices', tenantId] })
      client.invalidateQueries({ queryKey: ['dashboard', tenantId] })
    },
    onError: (e) => setError(e instanceof Error ? e : new Error('Could not create invoice')),
  })
  const recordPayment = useMutation({
    mutationFn: ({ invoiceId, amountMinor, method }: { invoiceId: string; amountMinor: number; method: string }) =>
      api(`/api/v1/quoteflow/invoices/${invoiceId}/payments`, {
        method: 'POST', body: JSON.stringify({ amountMinor, method }),
      }, tenantId),
    onSuccess: () => {
      setError(null)
      client.invalidateQueries({ queryKey: ['invoices', tenantId] })
      client.invalidateQueries({ queryKey: ['dashboard', tenantId] })
    },
    onError: (e) => setError(e instanceof Error ? e : new Error('Could not record payment')),
  })
  const eligibleQuotes = acceptedQuotes.data?.data.filter(
    (quote) => !invoices.data?.data.some((invoice) => invoice.quotationId === quote.id),
  ) ?? []

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const quotationId = form.get('quotationId')
    if (typeof quotationId === 'string' && quotationId) createInvoice.mutate(quotationId)
  }

  function pay(event: FormEvent<HTMLFormElement>, invoice: Invoice) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const amountMinor = Math.round(Number(form.get('amount')) * 100)
    recordPayment.mutate({ invoiceId: invoice.id, amountMinor, method: String(form.get('method')) })
  }

  return (
    <section>
      <div className="page-heading"><div><p className="eyebrow">Payments and billing</p><h1>Invoices</h1></div><span className="count-pill">{invoices.data?.meta.total ?? 0} total</span></div>
      <form className="create-form compact-form" onSubmit={create}>
        <h2><Plus size={18} /> Convert accepted quotation to invoice</h2>
        {eligibleQuotes.length === 0 && <p className="hint">Accept a quotation first. Invoices are issued immediately when converted.</p>}
        <div className="inline-form">
          <label>Accepted quotation<select name="quotationId" required disabled={!eligibleQuotes.length}>
            {eligibleQuotes.map((quote) => <option value={quote.id} key={quote.id}>{quote.quotationNumber} · {quote.customerSnapshot.displayName} · {money(quote.totalMinor, quote.currency)}</option>)}
          </select></label>
          <button disabled={createInvoice.isPending || !eligibleQuotes.length}>{createInvoice.isPending ? 'Creating…' : 'Create invoice'}</button>
        </div>
      </form>
      <DataError error={error ?? invoices.error ?? acceptedQuotes.error} />
      <div className="table-wrap"><table><thead><tr><th>Number</th><th>Customer</th><th>Issued</th><th>Status</th><th>Total</th><th>Paid</th><th>Balance</th><th>Record payment</th><th>Document</th></tr></thead>
        <tbody>{invoices.data?.data.map((invoice) => <tr key={invoice.id}>
          <td className="primary-cell">{invoice.invoiceNumber}</td><td>{invoice.customerSnapshot.displayName}</td>
          <td>{new Date(invoice.issueDate).toLocaleDateString('en-ZA')}</td><td><span className={`status ${invoice.status}`}>{invoice.status.replace('_', ' ')}</span></td>
          <td>{money(invoice.totalMinor, invoice.currency)}</td><td>{money(invoice.amountPaidMinor, invoice.currency)}</td><td>{money(invoice.balanceDueMinor, invoice.currency)}</td>
          <td>{invoice.balanceDueMinor > 0 ? <form className="payment-form" onSubmit={(event) => pay(event, invoice)}>
            <input name="amount" aria-label={`Payment amount for ${invoice.invoiceNumber}`} type="number" min="0.01" max={(invoice.balanceDueMinor / 100).toFixed(2)} step="0.01" defaultValue={(invoice.balanceDueMinor / 100).toFixed(2)} required />
            <select aria-label="Payment method" name="method"><option value="eft">EFT</option><option value="cash">Cash</option><option value="card">Card</option><option value="other">Other</option></select>
            <button disabled={recordPayment.isPending}>Record</button>
          </form> : <span className="muted">Settled</span>}</td>
          <td><PdfDownload path={`/api/v1/quoteflow/invoices/${invoice.id}/pdf`} tenantId={tenantId} filename={invoice.invoiceNumber} /></td>
        </tr>)}</tbody></table>
        {invoices.isLoading && <p className="table-empty">Loading invoices…</p>}
        {!invoices.isLoading && !invoices.error && invoices.data?.data.length === 0 && <p className="table-empty">No invoices yet. Convert an accepted quotation above.</p>}
      </div>
    </section>
  )
}

function ProfilePage({ tenantId, role, onUserUpdated }: {
  tenantId: string
  role: string
  onUserUpdated: (profile: { name: string; email: string }) => void
}) {
  const client = useQueryClient()
  const profile = useQuery({
    queryKey: ['user-profile'],
    queryFn: () => api<{ data: UserProfile }>('/api/v1/profile'),
  })
  const business = useQuery({
    queryKey: ['tenant-profile', tenantId],
    queryFn: () => api<{ tenant: TenantProfile }>('/api/v1/tenant', {}, tenantId),
  })
  const updatePersonal = useMutation({
    mutationFn: (body: { name: string; phone: string }) => api<{ data: { name: string; email: string; phone?: string } }>(
      '/api/v1/profile', { method: 'PATCH', body: JSON.stringify(body) },
    ),
    onSuccess: (response) => {
      onUserUpdated(response.data)
      client.invalidateQueries({ queryKey: ['user-profile'] })
    },
  })
  const saveIdentity = useMutation({
    mutationFn: (idNumber: string) => api<{ data: { isSet: boolean } }>(
      '/api/v1/profile/identity-number', { method: 'POST', body: JSON.stringify({ idNumber }) },
    ),
    onSuccess: () => client.invalidateQueries({ queryKey: ['user-profile'] }),
  })
  const requestEmailChange = useMutation({
    mutationFn: (body: { email: string; currentPassword: string }) => api<{ data: { status: 'pending'; email: string } }>(
      '/api/v1/profile/email-change', { method: 'POST', body: JSON.stringify(body) },
    ),
    onSuccess: () => client.invalidateQueries({ queryKey: ['user-profile'] }),
  })
  const updateBusiness = useMutation({
    mutationFn: (body: object) => api<{ tenant: TenantProfile }>('/api/v1/tenant', {
      method: 'PATCH', body: JSON.stringify(body),
    }, tenantId),
    onSuccess: (response) => {
      client.setQueryData(['tenant-profile', tenantId], response)
      client.invalidateQueries({ queryKey: ['tenant-profile', tenantId] })
    },
  })
  const canManageBusiness = ['owner', 'admin'].includes(role)
  const userProfile = profile.data?.data
  const tenantProfile = business.data?.tenant

  function submitPersonal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    updatePersonal.mutate({
      name: String(form.get('name') ?? ''),
      phone: String(form.get('phone') ?? ''),
    })
  }

  function submitIdentity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    saveIdentity.mutate(String(form.get('idNumber') ?? ''))
  }

  function submitEmailChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    requestEmailChange.mutate({
      email: String(form.get('newEmail') ?? ''),
      currentPassword: String(form.get('currentPassword') ?? ''),
    }, { onSuccess: () => formElement.reset() })
  }

  function submitBusiness(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    updateBusiness.mutate({
      name: form.get('businessName'),
      contactEmail: String(form.get('contactEmail') ?? ''),
      contactPhone: form.get('contactPhone') || '',
      vatNumber: form.get('vatNumber') || '',
      ...(tenantProfile?.registrationNumber ? {} : { registrationNumber: form.get('registrationNumber') || undefined }),
      businessAddress: readAddress(form, 'businessAddress', true),
    })
  }

  return <section>
    <div className="page-heading">
      <div><p className="eyebrow">Your account and workspace</p><h1>Profile settings</h1></div>
    </div>
    {userProfile && <div className={`profile-completion${userProfile.identity.isSet ? ' complete' : ''}`} role="status">
      <ShieldCheck size={18} />
      <span>{userProfile.identity.isSet
        ? 'Personal ID recorded securely and locked from further changes.'
        : 'A South African ID number is required to complete your personal profile.'}</span>
    </div>}
    <DataError error={profile.error} />
    <DataError error={business.error} />
    {(profile.isLoading || business.isLoading) && <p className="table-empty">Loading profile settings…</p>}
    {userProfile && tenantProfile && <div className="profile-layout">
      <section className="dashboard-panel profile-panel">
        <div className="dashboard-panel-heading">
          <div><p className="eyebrow">Personal information</p><h2><UserRound size={18} /> Your details</h2></div>
          <span className="panel-tag">Private to your account</span>
        </div>
        <form className="settings-form" onSubmit={submitPersonal}>
          <label>Full name<input name="name" required maxLength={120} defaultValue={userProfile.personal.name} /></label>
          <label>Phone number<input name="phone" type="tel" maxLength={40} defaultValue={userProfile.personal.phone ?? ''} /></label>
          <label>Login email
            <input value={userProfile.personal.email} readOnly aria-describedby="login-email-help" />
          </label>
          <p className="field-hint" id="login-email-help">
            {userProfile.personal.emailVerified ? 'Verified login email.' : 'This address has not been verified yet.'}
            {' '}Use the verification form below to change it.
          </p>
          <DataError error={updatePersonal.error instanceof Error ? updatePersonal.error : null} />
          <button className="primary-button" disabled={updatePersonal.isPending}>
            {updatePersonal.isPending ? 'Saving…' : 'Save personal details'}
          </button>
        </form>

        <div className="profile-divider" />
        <div className="profile-subheading"><Mail size={17} /><div><h3>Change login email</h3><p>Your current email stays active until the new address is verified.</p></div></div>
        {userProfile.personal.pendingEmail && <p className="profile-pending-note" role="status">
          Verification sent to {userProfile.personal.pendingEmail}. The link expires in 30 minutes.
        </p>}
        {!userProfile.emailChangeConfigured && <p className="profile-config-warning">
          Email verification is not configured yet. Ask the administrator to configure Resend before requesting an email change.
        </p>}
        <form className="settings-form compact" onSubmit={submitEmailChange}>
          <label>New email<input name="newEmail" type="email" required maxLength={254} autoComplete="email" /></label>
          <PasswordField name="currentPassword" label="Current password" autoComplete="current-password" />
          <DataError error={requestEmailChange.error instanceof Error ? requestEmailChange.error : null} />
          {requestEmailChange.data && <p className="profile-success" role="status">
            Verification sent. Your login email will change after confirmation.
          </p>}
          <button className="table-action" type="submit"
            disabled={!userProfile.emailChangeConfigured || requestEmailChange.isPending}>
            {requestEmailChange.isPending ? 'Sending verification…' : 'Send verification link'}
          </button>
        </form>

        <div className="profile-divider" />
        <div className="profile-subheading"><LockKeyhole size={17} /><div><h3>South African ID number</h3><p>Required to complete your profile; encrypted and permanently locked after saving.</p></div></div>
        {userProfile.identity.isSet
          ? <div className="profile-locked-value"><LockKeyhole size={16} /><span>Verified ID on file — value is encrypted and not displayed.</span></div>
          : <form className="settings-form compact" onSubmit={submitIdentity}>
            {!userProfile.identity.encryptionConfigured && <p className="profile-config-warning">
              ID encryption is not configured. An administrator must set PERSONAL_DATA_ENCRYPTION_KEY before an ID can be saved.
            </p>}
            <label>South African ID number
              <input name="idNumber" inputMode="numeric" autoComplete="off" maxLength={13} pattern="[0-9]{13}"
                required disabled={!userProfile.identity.encryptionConfigured} />
            </label>
            <DataError error={saveIdentity.error instanceof Error ? saveIdentity.error : null} />
            <button className="primary-button" disabled={!userProfile.identity.encryptionConfigured || saveIdentity.isPending}>
              {saveIdentity.isPending ? 'Saving securely…' : 'Save ID number'}
            </button>
          </form>}
      </section>

      <section className="dashboard-panel profile-panel">
        <div className="dashboard-panel-heading">
          <div><p className="eyebrow">Shared workspace information</p><h2><Building2 size={18} /> Business details</h2></div>
          <span className="panel-tag">{canManageBusiness ? 'Owner/admin access' : 'Read only'}</span>
        </div>
        {!canManageBusiness && <p className="field-hint business-permission-note">Only a workspace owner or admin can edit shared business details.</p>}
        <form className="settings-form" onSubmit={submitBusiness}>
          <fieldset disabled={!canManageBusiness} className="settings-fieldset">
            <label>Business name<input name="businessName" required maxLength={160} defaultValue={tenantProfile.name} /></label>
            <label>Business email<input name="contactEmail" type="email" maxLength={254} defaultValue={tenantProfile.contactEmail ?? ''} /></label>
            <label>Business phone<input name="contactPhone" type="tel" maxLength={40} defaultValue={tenantProfile.contactPhone ?? ''} /></label>
            <label>VAT number<input name="vatNumber" maxLength={20} defaultValue={tenantProfile.vatNumber ?? ''} /></label>
            <label>Business registration number
              <input name="registrationNumber" maxLength={20}
                placeholder="2024/123456/07 or CK2024/123456/23"
                pattern="(?:[0-9]{4}|[Cc][Kk][0-9]{4})/[0-9]{6}/[0-9]{2}"
                defaultValue={tenantProfile.registrationNumber ?? ''}
                readOnly={Boolean(tenantProfile.registrationNumber)} />
            </label>
            {tenantProfile.registrationNumber
              ? <p className="field-hint">CIPC registration number is locked after it is saved.</p>
              : <p className="field-hint">Optional. Enter a CIPC number in YYYY/NNNNNN/NN or CKYYYY/NNNNNN/NN format.</p>}
            <AddressFields prefix="businessAddress" title="Business address" value={tenantProfile.businessAddress} />
          </fieldset>
          <DataError error={updateBusiness.error instanceof Error ? updateBusiness.error : null} />
          {updateBusiness.data && <p className="profile-success" role="status">Business details saved.</p>}
          {canManageBusiness && <button className="primary-button" disabled={updateBusiness.isPending}>
            {updateBusiness.isPending ? 'Saving…' : 'Save business details'}
          </button>}
        </form>
      </section>
    </div>}
  </section>
}

function BillingPage({ tenantId }: { tenantId: string }) {
  const billing = useQuery({
    queryKey: ['billing', tenantId],
    queryFn: () => api<{ data: TenantBilling }>('/api/v1/billing', {}, tenantId),
  })
  const plans = useQuery({
    queryKey: ['billing-plans', tenantId],
    queryFn: () => api<{ data: TenantBillingPlan[] }>('/api/v1/billing/plans', {}, tenantId),
  })
  const planRequest = useMutation({
    mutationFn: (planCode: string) => api<{ data: { status: 'pending'; planCode: string; planName: string } }>(
      '/api/v1/billing/plan-requests',
      { method: 'POST', body: JSON.stringify({ planCode }) },
      tenantId,
    ),
  })
  const subscription = billing.data?.data.subscription
  const payments = billing.data?.data.payments ?? []

  return (
    <section>
      <div className="page-heading">
        <div><p className="eyebrow">EME QuoteFlow subscription</p><h1>Billing</h1></div>
        {subscription && <span className={`status ${subscription.status}`}>{subscription.status.replace('_', ' ')}</span>}
      </div>
      <DataError error={billing.error} />
      {billing.isLoading && <p className="table-empty">Loading subscription…</p>}
      {!billing.isLoading && !billing.error && <div className="metric-grid billing-overview">
        <article>
          <span>Current plan</span>
          <strong>{subscription?.plan.name ?? 'Not assigned'}</strong>
          <small>{subscription ? money(subscription.plan.priceMinor, subscription.plan.currency) : 'Contact EME to arrange a plan'}</small>
        </article>
        <article>
          <span>Subscription status</span>
          <strong>{subscription?.status.replace('_', ' ') ?? 'Unassigned'}</strong>
          <small>{subscription?.status === 'trialing' && subscription.trialEndsAt
            ? `Trial ends ${new Date(subscription.trialEndsAt).toLocaleDateString('en-ZA')}`
            : subscription?.status === 'past_due' && subscription.graceEndsAt
              ? `Grace period ends ${new Date(subscription.graceEndsAt).toLocaleDateString('en-ZA')}`
              : subscription?.currentPeriodEnd
                ? `Current period ends ${new Date(subscription.currentPeriodEnd).toLocaleDateString('en-ZA')}`
                : 'No online payment processing is available yet'}</small>
        </article>
      </div>}
      <section className="dashboard-panel">
        <div className="dashboard-panel-heading">
          <div><p className="eyebrow">Choose a tier</p><h2>Plans under consideration</h2></div>
          <span className="panel-tag">Draft pricing</span>
        </div>
        <p className="billing-intro">
          These proposed monthly tiers are not yet published. Request a tier and Established Media And Enterprises will follow up with you. Your request will not change your current access or trigger a charge.
        </p>
        <DataError error={plans.error} />
        <DataError error={planRequest.error} />
        {planRequest.data && <p className="billing-request-confirmation" role="status">
          Request received for {planRequest.data.data.planName}. EME will contact you; your subscription and access remain unchanged for now.
        </p>}
        {plans.isLoading && <p className="table-empty">Loading tier options…</p>}
        {!plans.isLoading && !plans.error && <div className="tenant-plan-grid">
          {plans.data?.data.map((plan) => {
            const isCurrent = subscription?.plan.code === plan.code
            const alreadyRequested = planRequest.data?.data.planCode === plan.code
            return <article className={`tenant-plan-card${isCurrent ? ' current' : ''}`} key={plan.code}>
              <div className="tenant-plan-header"><h3>{plan.name}</h3>{isCurrent && <span className="status active">Current</span>}</div>
              <strong className="tenant-plan-price">{money(plan.priceMinor, plan.currency)}<small> / month</small></strong>
              <span className="tenant-plan-status">Proposed · not yet published</span>
              <button className={isCurrent || alreadyRequested ? 'table-action' : 'primary-button'}
                disabled={isCurrent || alreadyRequested || planRequest.isPending}
                onClick={() => { planRequest.reset(); planRequest.mutate(plan.code) }}>
                {isCurrent ? 'Current tier' : alreadyRequested ? 'Request sent' : planRequest.isPending ? 'Sending request…' : 'Request this tier'}
              </button>
            </article>
          })}
          {!plans.data?.data.length && <p className="table-empty">No tiers are currently available to request.</p>}
        </div>}
        <p className="billing-disclaimer">Plan features and limits are not yet finalized or enforced. No checkout or automatic billing is enabled; EME manages subscription changes and payment records manually.</p>
      </section>
      <section className="dashboard-panel">
        <div className="dashboard-panel-heading"><div><p className="eyebrow">Account history</p><h2>Subscription payments</h2></div></div>
        <div className="table-wrap">
          <table><thead><tr><th>Date</th><th>Amount</th><th>Status</th><th>Reference</th><th>Notes</th></tr></thead>
            <tbody>{payments.map((payment) => <tr key={payment.id}>
              <td>{payment.paidAt ? new Date(payment.paidAt).toLocaleDateString('en-ZA') : new Date(payment.createdAt).toLocaleDateString('en-ZA')}</td>
              <td>{money(payment.amountMinor, payment.currency)}</td>
              <td><span className={`status ${payment.status}`}>{payment.status}</span></td>
              <td>{payment.providerReference ?? '—'}</td>
              <td>{payment.notes ?? '—'}</td>
            </tr>)}</tbody>
          </table>
          {!payments.length && <p className="table-empty">No subscription payment records yet.</p>}
        </div>
      </section>
    </section>
  )
}

function EmailChangeVerificationPage({ onVerified }: { onVerified: (email: string) => void }) {
  const location = useLocation()
  const token = new URLSearchParams(location.search).get('token')
  const verify = useMutation({
    mutationFn: () => api<{ data: { email: string } }>('/api/v1/profile/verify-email-change', {
      method: 'POST',
      body: JSON.stringify({ token }),
    }),
    onSuccess: (response) => onVerified(response.data.email),
  })

  return <div className="auth-main">
    <section className="auth-panel email-verification-panel">
      <p className="eyebrow">QuoteFlow account security</p>
      <h1>Confirm your new email</h1>
      <p className="auth-intro">Confirm this change to use the new address for future sign-ins.</p>
      {!token && <p className="form-error" role="alert">This verification link is missing its token.</p>}
      <DataError error={verify.error instanceof Error ? verify.error : null} />
      {verify.isSuccess
        ? <p className="profile-success" role="status">Your login email has been verified. Redirecting…</p>
        : <button disabled={!token || verify.isPending} onClick={() => verify.mutate()}>
          {verify.isPending ? 'Verifying…' : 'Confirm email change'}
        </button>}
      <Link className="text-button" to="/login">Return to sign in</Link>
    </section>
  </div>
}

function DataError({ error }: { error: Error | null }) {
  return error ? <p className="form-error" role="alert">{error.message}</p> : null
}

function Auth({ mode, onAuthenticated }: { mode: 'login' | 'register'; onAuthenticated: (me: Me) => void }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true); setError('')
    const form = new FormData(event.currentTarget)
    try {
      if (mode === 'register') {
        const body = registerSchema.parse({
          name: form.get('name'), email: form.get('email'), password: form.get('password'),
          businessName: form.get('businessName'),
        })
        await api('/api/v1/auth/register', { method: 'POST', body: JSON.stringify(body) })
      } else {
        const body = loginSchema.parse({
          email: form.get('email'), password: form.get('password'),
        })
        await api('/api/v1/auth/login', { method: 'POST', body: JSON.stringify(body) })
      }
      onAuthenticated(await api<Me>('/api/v1/auth/me'))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Authentication failed')
    } finally { setBusy(false) }
  }

  return (
    <div className="public-site auth-site">
      <PublicHeader />
      <main className="auth-main">
        <section className="auth-panel">
          <p className="eyebrow">{mode === 'login' ? 'Welcome to QuoteFlow' : 'Start with QuoteFlow'}</p>
          <h1>{mode === 'login' ? 'Welcome back' : 'Create your workspace'}</h1>
          <p className="auth-intro">{mode === 'login' ? 'Sign in to continue to your business workspace.' : 'Set up your business workspace and start organising your documents.'}</p>
          <form onSubmit={submit}>
            {mode === 'register' && <label>Full name<input name="name" autoComplete="name" required /></label>}
            {mode === 'register' && <label>Business name<input name="businessName" autoComplete="organization" required /></label>}
            <label>Email<input name="email" type="email" autoComplete="email" required /></label>
            <PasswordField
              name="password"
              label="Password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              minLength={12}
            />
            {error && <p className="form-error" role="alert">{error}</p>}
            <button disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
          </form>
          <Link className="text-button" to={mode === 'login' ? '/register' : '/login'}>
            {mode === 'login' ? 'New to QuoteFlow? Create an account' : 'Already have an account? Sign in'}
          </Link>
        </section>
      </main>
      <PublicFooter />
    </div>
  )
}

export default function App() {
  const [me, setMe] = useState<Me | null>(null)
  const [checking, setChecking] = useState(true)
  const queryClient = useQueryClient()
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    if (location.pathname === '/demo') return
    api<Me>('/api/v1/auth/me').then(setMe).catch(() => setMe(null)).finally(() => setChecking(false))
  }, [location.pathname])

  async function logout() {
    await api('/api/v1/auth/logout', { method: 'POST' })
    queryClient.clear()
    setMe(null)
  }

  if (location.pathname === '/demo') return <DemoPage />
  if (checking) return <div className="loading">Loading QuoteFlow…</div>
  if (location.pathname === '/verify-email-change') {
    return <EmailChangeVerificationPage onVerified={(email) => {
      if (me) setMe((current) => current ? { ...current, user: { ...current.user, email } } : current)
      navigate(me ? '/profile' : '/login')
    }} />
  }
  if (!me) {
    if (location.pathname === '/login' || location.pathname === '/register') {
      return <Auth
        mode={location.pathname === '/register' ? 'register' : 'login'}
        onAuthenticated={(authenticated) => {
          setMe(authenticated)
          navigate('/')
        }}
      />
    }
    return <LandingPage />
  }
  const tenant = me.memberships.find((membership) => membership.tenantStatus === 'active'
    && membership.subscription?.accessAllowed !== false)
  if (me.user.platformAdmin) {
    return <PlatformAdminPortal me={me} onLogout={() => { void logout() }} />
  }
  if (!tenant) {
    const unavailableWorkspace = me.memberships[0]
    const subscriptionPausedWorkspace = me.memberships.find((membership) => membership.tenantStatus === 'active'
      && membership.subscription?.accessAllowed === false)
    if (subscriptionPausedWorkspace) {
      return (
        <div className="workspace-access">
          <img src={publicAsset('quoteflow-logo.svg')} alt="QuoteFlow by Established Media And Enterprises" />
          <h1>Subscription access paused</h1>
          <p>Your {subscriptionPausedWorkspace.subscription?.planName ?? 'QuoteFlow'} subscription is {subscriptionPausedWorkspace.subscription?.status.replace('_', ' ')}. Contact Established Media And Enterprises for assistance or renewal.</p>
          <BillingPage tenantId={subscriptionPausedWorkspace.tenantId} />
          <button onClick={() => { void logout() }}>Sign out</button>
        </div>
      )
    }
    return (
      <div className="workspace-access">
        <img src={publicAsset('quoteflow-logo.svg')} alt="QuoteFlow by Established Media And Enterprises" />
        <h1>{unavailableWorkspace ? 'Workspace access paused' : 'No workspace available'}</h1>
        <p>{unavailableWorkspace
          ? `Access to ${unavailableWorkspace.tenantName} is ${unavailableWorkspace.tenantStatus}. Contact Established Media And Enterprises for assistance.`
          : 'Your account is not associated with a business workspace.'}</p>
        <button onClick={() => { void logout() }}>Sign out</button>
      </div>
    )
  }

  return (
    <Shell me={me} tenant={tenant} onLogout={() => { void logout() }}>
      <Routes>
        <Route path="/" element={<Dashboard tenantId={tenant.tenantId} />} />
        <Route path="/customers" element={<CustomersPage tenantId={tenant.tenantId} />} />
        <Route path="/catalogue" element={<CataloguePage tenantId={tenant.tenantId} />} />
        <Route path="/quotations" element={<QuotationsPage tenantId={tenant.tenantId} />} />
        <Route path="/invoices" element={<InvoicesPage tenantId={tenant.tenantId} />} />
        <Route path="/billing" element={<BillingPage tenantId={tenant.tenantId} />} />
        <Route path="/profile" element={<ProfilePage tenantId={tenant.tenantId} role={tenant.role}
          onUserUpdated={(profile) => setMe((current) => current
            ? { ...current, user: { ...current.user, name: profile.name, email: profile.email } }
            : current)} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Shell>
  )
}
