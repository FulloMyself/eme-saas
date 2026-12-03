import { Router } from 'express';
import mongoose from 'mongoose';
import { requirePermission } from '../../middleware/requirePermission.js';
import { hasPermission } from '../permissions/roles.js';
import { AuditLog } from '../audit/audit.model.js';
import { User } from '../users/user.model.js';
import { Customer } from './customer.model.js';
import { CatalogueItem } from './catalogue.model.js';
import { Quotation } from './quotation.model.js';
import { Invoice } from './invoice.model.js';

const activityActions = [
  'customer.created',
  'quotation.created',
  'quotation.updated',
  'quotation.sent',
  'quotation.accepted',
  'quotation.declined',
  'quotation.expired',
  'quotation.cancelled',
  'invoice.issued',
  'payment.recorded',
];

async function monthlyCounts(model, tenantId, dateField, trendStart, extraMatch = {}) {
  return model.aggregate([
    {
      $match: {
        tenantId,
        ...extraMatch,
        [dateField]: { $gte: trendStart },
      },
    },
    {
      $group: {
        _id: {
          $dateToString: {
            format: '%Y-%m',
            date: `$${dateField}`,
            timezone: 'UTC',
          },
        },
        count: { $sum: 1 },
      },
    },
  ]);
}

function activityCopy(event, related, canViewFinancials) {
  const { action, metadata = {} } = event;
  const customerName = related.customer?.displayName ?? related.quotation?.customerSnapshot?.displayName;
  const quotationNumber = related.quotation?.quotationNumber ?? metadata.quotationNumber;
  const invoiceNumber = related.invoice?.invoiceNumber ?? metadata.invoiceNumber;
  const quotationSuffix = quotationNumber ? ` ${quotationNumber}` : '';
  const customerSuffix = customerName ? ` for ${customerName}` : '';

  if (action === 'customer.created') {
    return { category: 'customer', title: 'Customer added', description: customerName ?? 'A new customer was added' };
  }
  if (action === 'quotation.created') {
    return {
      category: 'quotation',
      title: 'Quotation created',
      description: `${quotationNumber ?? 'A quotation'}${customerSuffix}`,
    };
  }
  if (action === 'quotation.updated') {
    return {
      category: 'quotation',
      title: 'Draft quotation updated',
      description: `${quotationNumber ?? 'A quotation'}${customerSuffix}`,
    };
  }
  if (action.startsWith('quotation.')) {
    const status = action.slice('quotation.'.length);
    const titles = {
      sent: 'Quotation marked as sent',
      accepted: 'Quotation accepted',
      declined: 'Quotation declined',
      expired: 'Quotation expired',
      cancelled: 'Quotation cancelled',
    };
    return {
      category: 'quotation',
      title: titles[status] ?? 'Quotation updated',
      description: `${quotationNumber ?? 'A quotation'}${customerSuffix}`,
    };
  }
  if (action === 'invoice.issued') {
    return {
      category: 'invoice',
      title: 'Invoice issued',
      description: [invoiceNumber ?? 'A new invoice', related.quotation?.quotationNumber
        ? `from ${related.quotation.quotationNumber}` : null].filter(Boolean).join(' · '),
    };
  }
  return {
    category: 'payment',
    title: 'Payment recorded',
    description: invoiceNumber ? `For ${invoiceNumber}` : 'A payment was recorded',
    ...(canViewFinancials && Number.isFinite(metadata.amountMinor) ? {
      amountMinor: metadata.amountMinor,
      currency: metadata.currency,
    } : {}),
  };
}

async function recentActivity(tenantId, canViewFinancials) {
  const events = await AuditLog.find({ tenantId, action: { $in: activityActions } })
    .sort({ occurredAt: -1 })
    .limit(8)
    .select('action entityType entityId actorUserId occurredAt metadata')
    .lean();
  const customerIds = events
    .filter((event) => event.entityType === 'customer' && event.entityId)
    .map((event) => event.entityId);
  const quotationIds = events
    .filter((event) => event.entityType === 'quotation' && event.entityId)
    .map((event) => event.entityId);
  const invoiceIds = events
    .filter((event) => event.entityType === 'invoice' && event.entityId)
    .map((event) => event.entityId);
  const linkedQuotationIds = events
    .filter((event) => event.action === 'invoice.issued' && event.metadata?.quotationId)
    .map((event) => event.metadata.quotationId);
  const paymentInvoiceIds = events
    .filter((event) => event.action === 'payment.recorded' && event.metadata?.invoiceId)
    .map((event) => event.metadata.invoiceId);
  const actorIds = events.map((event) => event.actorUserId).filter(Boolean);

  const [customers, quotations, invoices, actors] = await Promise.all([
    Customer.find({ tenantId, _id: { $in: customerIds } }).select('displayName').lean(),
    Quotation.find({ tenantId, _id: { $in: [...quotationIds, ...linkedQuotationIds] } })
      .select('quotationNumber customerSnapshot').lean(),
    Invoice.find({ tenantId, _id: { $in: [...invoiceIds, ...paymentInvoiceIds] } })
      .select('invoiceNumber').lean(),
    User.find({ _id: { $in: actorIds } }).select('name').lean(),
  ]);
  const customerById = new Map(customers.map((customer) => [String(customer._id), customer]));
  const quotationById = new Map(quotations.map((quotation) => [String(quotation._id), quotation]));
  const invoiceById = new Map(invoices.map((invoice) => [String(invoice._id), invoice]));
  const actorById = new Map(actors.map((actor) => [String(actor._id), actor]));

  return events.map((event) => {
    const eventId = String(event.entityId ?? '');
    const linkedQuotation = event.action === 'invoice.issued'
      ? quotationById.get(String(event.metadata?.quotationId))
      : null;
    const invoiceId = event.action === 'payment.recorded'
      ? event.metadata?.invoiceId
      : eventId;
    const related = {
      customer: customerById.get(eventId),
      quotation: quotationById.get(eventId) ?? linkedQuotation,
      invoice: invoiceById.get(String(invoiceId)),
    };
    return {
      id: String(event._id),
      action: event.action,
      ...activityCopy(event, related, canViewFinancials),
      actorName: actorById.get(String(event.actorUserId))?.name,
      occurredAt: event.occurredAt,
    };
  });
}

export function createQuoteFlowDashboardRouter() {
  const router = Router();

  router.get('/', requirePermission('tenant.view'), async (req, res, next) => {
    try {
      const tenantId = req.tenant.id;
      const tenantObjectId = new mongoose.Types.ObjectId(tenantId);
      const canViewFinancials = hasPermission(req.tenant.role, 'reports.view');
      const now = new Date();
      const monthKeys = Array.from({ length: 6 }, (_, index) => {
        const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + index, 1));
        return `${month.getUTCFullYear()}-${String(month.getUTCMonth() + 1).padStart(2, '0')}`;
      });
      const trendStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
      const [customerCount, catalogueItemCount, quotationCount, invoiceCount, draftCount, sentCount, acceptedCount,
        invoicedQuotationCount, customerMonths, quotationMonths, invoiceMonths, [financials], activity] = await Promise.all([
        Customer.countDocuments({ tenantId, status: 'active' }),
        CatalogueItem.countDocuments({ tenantId, status: 'active' }),
        Quotation.countDocuments({ tenantId }),
        Invoice.countDocuments({ tenantId, status: { $ne: 'void' } }),
        Quotation.countDocuments({ tenantId, status: 'draft' }),
        Quotation.countDocuments({ tenantId, sentAt: { $exists: true, $ne: null } }),
        Quotation.countDocuments({ tenantId, status: 'accepted' }),
        Invoice.countDocuments({ tenantId, quotationId: { $exists: true, $ne: null }, status: { $ne: 'void' } }),
        monthlyCounts(Customer, tenantObjectId, 'createdAt', trendStart),
        monthlyCounts(Quotation, tenantObjectId, 'createdAt', trendStart),
        monthlyCounts(Invoice, tenantObjectId, 'issuedAt', trendStart, { status: { $ne: 'void' } }),
        canViewFinancials ? Invoice.aggregate([
          { $match: { tenantId: tenantObjectId, status: { $ne: 'void' } } },
          {
            $group: {
              _id: null,
              amountInvoicedMinor: { $sum: '$totalMinor' },
              amountCollectedMinor: { $sum: '$amountPaidMinor' },
              balanceDueMinor: { $sum: '$balanceDueMinor' },
            },
          },
        ]) : Promise.resolve([]),
        recentActivity(tenantId, canViewFinancials),
      ]);
      const countByMonth = (rows) => new Map(rows.map((row) => [row._id, row.count]));
      const customersByMonth = countByMonth(customerMonths);
      const quotationsByMonth = countByMonth(quotationMonths);
      const invoicesByMonth = countByMonth(invoiceMonths);
      const conversionRateBps = acceptedCount
        ? Math.round((invoicedQuotationCount / acceptedCount) * 10000)
        : 0;

      res.json({
        data: {
          customerCount,
          catalogueItemCount,
          quotationCount,
          invoiceCount,
          quotationFunnel: {
            draftCount,
            sentCount,
            acceptedCount,
            invoicedCount: invoicedQuotationCount,
            conversionRateBps,
          },
          monthlyActivity: monthKeys.map((month) => ({
            month,
            customers: customersByMonth.get(month) ?? 0,
            quotations: quotationsByMonth.get(month) ?? 0,
            invoices: invoicesByMonth.get(month) ?? 0,
          })),
          recentActivity: activity,
          ...(canViewFinancials ? {
            amountInvoicedMinor: financials?.amountInvoicedMinor ?? 0,
            amountCollectedMinor: financials?.amountCollectedMinor ?? 0,
            balanceDueMinor: financials?.balanceDueMinor ?? 0,
          } : {}),
        },
        meta: { requestId: req.id },
      });
    } catch (e) { next(e); }
  });

  return router;
}
