import { useState } from 'react'
import { ArrowRight, Check, CircleDollarSign, FileText, LayoutDashboard, Package, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import './Demo.css'

const demoCustomers = [
  { name: 'Avery & Co. Design', email: 'accounts@averydesign.example', since: '12 Nov 2026', status: 'Active' },
  { name: 'Northstar Wellness', email: 'hello@northstar.example', since: '06 Nov 2026', status: 'Active' },
  { name: 'Oak & Ivy Studio', email: 'office@oakivy.example', since: '29 Oct 2026', status: 'Active' },
  { name: 'Brightside Events', email: 'team@brightside.example', since: '18 Oct 2026', status: 'Active' },
]

const demoCatalogue = [
  { name: 'Brand identity package', description: 'Logo, guidelines and stationery', price: 'R 8,500.00', status: 'Active' },
  { name: 'Website design', description: 'Five-page responsive website', price: 'R 14,000.00', status: 'Active' },
  { name: 'Monthly design support', description: 'Up to 10 hours of design work', price: 'R 4,200.00', status: 'Active' },
  { name: 'Social media starter kit', description: '12 branded post templates', price: 'R 3,600.00', status: 'Active' },
]

const demoDocuments = [
  { number: 'QT-2026-0048', customer: 'Avery & Co. Design', date: '02 Dec 2026', amount: 'R 8,500.00', status: 'Accepted' },
  { number: 'QT-2026-0047', customer: 'Northstar Wellness', date: '30 Nov 2026', amount: 'R 14,000.00', status: 'Sent' },
  { number: 'QT-2026-0046', customer: 'Oak & Ivy Studio', date: '27 Nov 2026', amount: 'R 4,200.00', status: 'Draft' },
  { number: 'QT-2026-0045', customer: 'Brightside Events', date: '21 Nov 2026', amount: 'R 3,600.00', status: 'Accepted' },
]

const demoInvoices = [
  { number: 'INV-2026-0031', customer: 'Avery & Co. Design', date: '02 Dec 2026', amount: 'R 8,500.00', status: 'Paid' },
  { number: 'INV-2026-0030', customer: 'Brightside Events', date: '24 Nov 2026', amount: 'R 3,600.00', status: 'Part paid' },
  { number: 'INV-2026-0029', customer: 'Maple Street Café', date: '18 Nov 2026', amount: 'R 6,350.00', status: 'Due' },
  { number: 'INV-2026-0028', customer: 'Northstar Wellness', date: '11 Nov 2026', amount: 'R 14,000.00', status: 'Paid' },
]

const navigation = [
  { label: 'Dashboard', icon: LayoutDashboard },
  { label: 'Customers', icon: Users },
  { label: 'Catalogue', icon: Package },
  { label: 'Quotations', icon: FileText },
  { label: 'Invoices', icon: CircleDollarSign },
] as const

type DemoSection = typeof navigation[number]['label']

function Status({ children }: { children: string }) {
  const tone = children === 'Paid' || children === 'Accepted' || children === 'Active'
    ? 'success'
    : children === 'Due' || children === 'Draft' ? 'neutral' : 'warning'
  return <span className={`demo-status ${tone}`}>{children}</span>
}

function RecordsTable({ section }: { section: Exclude<DemoSection, 'Dashboard'> }) {
  if (section === 'Customers') {
    return (
      <div className="demo-table-scroll"><table className="demo-table">
        <thead><tr><th>Customer</th><th>Added</th><th>Status</th></tr></thead>
        <tbody>{demoCustomers.map((customer) => <tr key={customer.email}>
          <td><strong>{customer.name}</strong><small>{customer.email}</small></td>
          <td>{customer.since}</td><td><Status>{customer.status}</Status></td>
        </tr>)}</tbody>
      </table></div>
    )
  }

  if (section === 'Catalogue') {
    return (
      <div className="demo-table-scroll"><table className="demo-table">
        <thead><tr><th>Product or service</th><th>Unit price</th><th>Status</th></tr></thead>
        <tbody>{demoCatalogue.map((item) => <tr key={item.name}>
          <td><strong>{item.name}</strong><small>{item.description}</small></td>
          <td>{item.price}</td><td><Status>{item.status}</Status></td>
        </tr>)}</tbody>
      </table></div>
    )
  }

  const records = section === 'Quotations' ? demoDocuments : demoInvoices
  return (
    <div className="demo-table-scroll"><table className="demo-table">
      <thead><tr><th>Document</th><th>Customer</th><th>Date</th><th>Amount</th><th>Status</th></tr></thead>
      <tbody>{records.map((record) => <tr key={record.number}>
        <td><strong>{record.number}</strong></td><td>{record.customer}</td>
        <td>{record.date}</td><td>{record.amount}</td><td><Status>{record.status}</Status></td>
      </tr>)}</tbody>
    </table></div>
  )
}

export default function DemoPage() {
  const [section, setSection] = useState<DemoSection>('Dashboard')

  return (
    <div className="demo-page">
      <header className="public-header">
        <div className="public-header-inner">
          <Link to="/" className="public-logo-link" aria-label="QuoteFlow home">
            <img src={`${import.meta.env.BASE_URL}quoteflow-logo.svg`} alt="QuoteFlow by Established Media And Enterprises" />
          </Link>
          <span className="demo-header-label">INTERACTIVE PRODUCT TOUR</span>
          <div className="public-actions">
            <Link className="public-login" to="/login">Sign in</Link>
            <Link className="public-button" to="/register">Create workspace <ArrowRight size={16} /></Link>
          </div>
        </div>
      </header>

      <main className="demo-main">
        <div className="demo-disclaimer">
          <span><Check size={16} /> Sample workspace</span>
          <p>This is a read-only demo with fictional data. Navigation is simulated; changes and transactions are disabled.</p>
        </div>

        <div className="demo-app">
          <aside className="demo-sidebar" aria-label="Demo workspace navigation">
            <div className="demo-tenant"><span className="demo-tenant-mark">H</span><span><strong>Harbour Studio</strong><small>Sample workspace</small></span></div>
            <nav>
              {navigation.map(({ label, icon: Icon }) => (
                <button key={label} type="button" className={section === label ? 'demo-nav-item active' : 'demo-nav-item'}
                  aria-current={section === label ? 'page' : undefined} onClick={() => setSection(label)}>
                  <Icon size={17} />{label}
                </button>
              ))}
            </nav>
            <div className="demo-account"><span>JD</span><div><strong>Jamie Demo</strong><small>Sample account</small></div></div>
          </aside>

          <section className="demo-content" aria-label={`${section} sample`}>
            <div className="demo-page-heading">
              <div><p className="eyebrow">{section === 'Dashboard' ? 'Workspace overview' : 'Sample workspace records'}</p><h1>{section}</h1></div>
              <span className="demo-readonly">Read-only demo</span>
            </div>

            {section === 'Dashboard' ? (
              <>
                <div className="demo-metrics">
                  <article><span><Users size={15} /> Customers</span><strong>24</strong><small>3 added this month</small></article>
                  <article><span><Package size={15} /> Catalogue items</span><strong>18</strong><small>Ready to add to quotes</small></article>
                  <article><span><FileText size={15} /> Quotations</span><strong>12</strong><small>8 sent to customers</small></article>
                  <article><span><CircleDollarSign size={15} /> Outstanding</span><strong>R 18,450</strong><small>Across 3 invoices</small></article>
                </div>

                <div className="demo-dashboard-panels">
                  <section className="demo-panel demo-activity-panel">
                    <div className="demo-panel-heading"><div><p className="eyebrow">Recent activity</p><h2>Documents in progress</h2></div><span>Sample data</span></div>
                    <div className="demo-table-scroll"><table className="demo-table">
                      <thead><tr><th>Quotation</th><th>Customer</th><th>Amount</th><th>Status</th></tr></thead>
                      <tbody>{demoDocuments.slice(0, 3).map((document) => <tr key={document.number}>
                        <td><strong>{document.number}</strong><small>{document.date}</small></td>
                        <td>{document.customer}</td><td>{document.amount}</td><td><Status>{document.status}</Status></td>
                      </tr>)}</tbody>
                    </table></div>
                  </section>
                  <section className="demo-panel demo-flow-panel">
                    <div className="demo-panel-heading"><div><p className="eyebrow">Your workflow</p><h2>From quote to payment</h2></div></div>
                    <ol className="demo-flow">
                      <li><span>01</span><div><strong>Save customer details</strong><small>Keep contacts together</small></div><Check size={16} /></li>
                      <li><span>02</span><div><strong>Prepare a quotation</strong><small>Reuse catalogue items</small></div><Check size={16} /></li>
                      <li><span>03</span><div><strong>Invoice accepted work</strong><small>Track payments and balances</small></div><Check size={16} /></li>
                    </ol>
                  </section>
                </div>
              </>
            ) : (
              <section className="demo-panel demo-records-panel">
                <div className="demo-panel-heading"><div><p className="eyebrow">Example records</p><h2>{section} in Harbour Studio</h2></div><span>Fictional data</span></div>
                <RecordsTable section={section} />
              </section>
            )}

            <div className="demo-footer-cta">
              <p>Ready to manage your own customer workflow?</p>
              <Link to="/register">Create your workspace <ArrowRight size={15} /></Link>
            </div>
          </section>
        </div>
      </main>
      <footer className="demo-site-footer"><Link to="/">← Back to QuoteFlow</Link><span>Demo data is fictional and is not saved.</span></footer>
    </div>
  )
}
