import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { requirePermission } from '../../middleware/requirePermission.js';
import { validate } from '../../shared/validate.js';
import { badRequest, conflict, notFound } from '../../shared/errors.js';
import { recordAudit } from '../audit/audit.service.js';
import { DocumentSequence } from './document-sequence.model.js';
import { Invoice } from './invoice.model.js';
import { InvoiceItem } from './invoice-item.model.js';
import { Payment } from './payment.model.js';
import { Quotation } from './quotation.model.js';
import { QuotationItem } from './quotation-item.model.js';
import { createDocumentPdf, setPdfDownloadHeaders } from './document-pdf.js';

const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const idParam = z.object({ id: z.string().regex(/^[0-9a-fA-F]{24}$/) });
const createBody = z.object({
  quotationId: z.string().regex(/^[0-9a-fA-F]{24}$/),
  dueDate: dateOnly.optional(),
}).strict();
const paymentBody = z.object({
  amountMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  paymentDate: dateOnly.optional(),
  method: z.enum(['cash', 'eft', 'card', 'other']),
  reference: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(1000).optional(),
}).strict();
const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  status: z.enum(['issued', 'partially_paid', 'paid', 'overdue', 'void']).optional(),
}).strict();

function utcDate(value) {
  return value ? new Date(`${value}T00:00:00.000Z`) : undefined;
}

const publicInvoice = (invoice) => ({
  id: String(invoice._id),
  tenantId: String(invoice.tenantId),
  customerId: String(invoice.customerId),
  quotationId: invoice.quotationId ? String(invoice.quotationId) : undefined,
  invoiceNumber: invoice.invoiceNumber,
  sequenceNumber: invoice.sequenceNumber,
  status: invoice.status,
  issueDate: invoice.issueDate,
  dueDate: invoice.dueDate,
  currency: invoice.currency,
  subtotalMinor: invoice.subtotalMinor,
  discountMinor: invoice.discountMinor,
  taxTotalMinor: invoice.taxTotalMinor,
  totalMinor: invoice.totalMinor,
  amountPaidMinor: invoice.amountPaidMinor,
  balanceDueMinor: invoice.balanceDueMinor,
  customerSnapshot: invoice.customerSnapshot,
  businessSnapshot: invoice.businessSnapshot,
  notes: invoice.notes,
  terms: invoice.terms,
  issuedAt: invoice.issuedAt,
  createdAt: invoice.createdAt,
  updatedAt: invoice.updatedAt,
});

const publicPayment = (payment) => ({
  id: String(payment._id),
  invoiceId: String(payment.invoiceId),
  amountMinor: payment.amountMinor,
  currency: payment.currency,
  paymentDate: payment.paymentDate,
  method: payment.method,
  reference: payment.reference,
  status: payment.status,
  notes: payment.notes,
  createdAt: payment.createdAt,
});

export function createInvoicesRouter() {
  const router = Router();

  router.get('/', requirePermission('invoices.view'), validate({ query: listQuery }), async (req, res, next) => {
    try {
      const filter = { tenantId: req.tenant.id };
      if (req.query.status) filter.status = req.query.status;
      const [invoices, total] = await Promise.all([
        Invoice.find(filter).sort({ issueDate: -1, createdAt: -1 }).skip((req.query.page - 1) * req.query.limit).limit(req.query.limit).lean(),
        Invoice.countDocuments(filter),
      ]);
      res.json({ data: invoices.map(publicInvoice), meta: { requestId: req.id, page: req.query.page, limit: req.query.limit, total } });
    } catch (e) { next(e); }
  });

  router.post('/', requirePermission('invoices.create'), validate({ body: createBody }), async (req, res, next) => {
    try {
      let invoiceId;
      await mongoose.connection.transaction(async (session) => {
        const quotation = await Quotation.findOne({
          _id: req.body.quotationId,
          tenantId: req.tenant.id,
          status: 'accepted',
        }).session(session).lean();
        if (!quotation) throw notFound('Accepted quotation not found');
        const quotationItems = await QuotationItem.find({
          tenantId: req.tenant.id,
          quotationId: quotation._id,
        }).sort({ position: 1 }).session(session).lean();
        if (!quotationItems.length) throw conflict('QUOTATION_HAS_NO_LINES', 'Quotation has no line items');

        const issueDate = new Date();
        const dueDate = utcDate(req.body.dueDate);
        if (dueDate && dueDate < new Date(`${issueDate.toISOString().slice(0, 10)}T00:00:00.000Z`)) {
          throw badRequest('INVALID_DATE_RANGE', 'dueDate cannot be before issueDate');
        }
        const sequence = await DocumentSequence.findOneAndUpdate(
          { tenantId: req.tenant.id, documentType: 'invoice' },
          [{
            $set: {
              tenantId: req.tenant.id,
              documentType: 'invoice',
              prefix: { $ifNull: ['$prefix', 'I'] },
              padding: { $ifNull: ['$padding', 4] },
              nextNumber: { $add: [{ $ifNull: ['$nextNumber', 0] }, 1] },
            },
          }],
          { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true, session, updatePipeline: true },
        );
        const sequenceNumber = sequence.nextNumber;
        const invoiceNumber = `${sequence.prefix}-${issueDate.getUTCFullYear()}-${String(sequenceNumber).padStart(sequence.padding, '0')}`;
        const [invoice] = await Invoice.create([{
          tenantId: req.tenant.id,
          customerId: quotation.customerId,
          quotationId: quotation._id,
          invoiceNumber,
          sequenceNumber,
          status: 'issued',
          issueDate: new Date(`${issueDate.toISOString().slice(0, 10)}T00:00:00.000Z`),
          dueDate,
          currency: quotation.currency,
          subtotalMinor: quotation.subtotalMinor,
          discountMinor: quotation.discountMinor,
          taxTotalMinor: quotation.taxTotalMinor,
          totalMinor: quotation.totalMinor,
          amountPaidMinor: 0,
          balanceDueMinor: quotation.totalMinor,
          customerSnapshot: quotation.customerSnapshot.toObject?.() ?? quotation.customerSnapshot,
          businessSnapshot: quotation.businessSnapshot,
          notes: quotation.notes,
          terms: quotation.terms,
          issuedAt: issueDate,
          createdBy: req.user.id,
        }], { session });
        await InvoiceItem.create(quotationItems.map((item) => ({
          tenantId: req.tenant.id,
          invoiceId: invoice._id,
          position: item.position,
          catalogueItemId: item.catalogueItemId,
          description: item.description,
          quantity: item.quantity,
          unit: item.unit,
          unitPriceMinor: item.unitPriceMinor,
          discountMinor: item.discountMinor,
          taxCode: item.taxCode,
          taxRateBps: item.taxRateBps,
          taxAmountMinor: item.taxAmountMinor,
          lineTotalMinor: item.lineTotalMinor,
        })), { session });
        await recordAudit({ tenantId: req.tenant.id, actorUserId: req.user.id, action: 'invoice.issued',
          entityType: 'invoice', entityId: String(invoice._id), requestId: req.id,
          metadata: { invoiceNumber, quotationId: String(quotation._id) } }, { session });
        invoiceId = invoice._id;
      });
      const invoice = await Invoice.findOne({ _id: invoiceId, tenantId: req.tenant.id }).lean();
      res.status(201).json({ data: publicInvoice(invoice), meta: { requestId: req.id } });
    } catch (e) {
      if (e?.code === 11000) return next(conflict('INVOICE_ALREADY_EXISTS', 'An invoice already exists for this quotation'));
      next(e);
    }
  });

  router.get('/:id', requirePermission('invoices.view'), validate({ params: idParam }), async (req, res, next) => {
    try {
      const invoice = await Invoice.findOne({ _id: req.params.id, tenantId: req.tenant.id }).lean();
      if (!invoice) throw notFound('Invoice not found');
      const [lines, payments] = await Promise.all([
        InvoiceItem.find({ tenantId: req.tenant.id, invoiceId: invoice._id }).sort({ position: 1 }).lean(),
        Payment.find({ tenantId: req.tenant.id, invoiceId: invoice._id, status: 'recorded' }).sort({ paymentDate: -1 }).lean(),
      ]);
      res.json({ data: { ...publicInvoice(invoice), lines, payments: payments.map(publicPayment) }, meta: { requestId: req.id } });
    } catch (e) { next(e); }
  });

  router.get('/:id/pdf', requirePermission('invoices.view'), validate({ params: idParam }), async (req, res, next) => {
    try {
      const invoice = await Invoice.findOne({ _id: req.params.id, tenantId: req.tenant.id }).lean();
      if (!invoice) throw notFound('Invoice not found');
      const lines = await InvoiceItem.find({ tenantId: req.tenant.id, invoiceId: invoice._id }).sort({ position: 1 }).lean();
      setPdfDownloadHeaders(res, invoice.invoiceNumber);
      const pdf = createDocumentPdf({ kind: 'invoice', document: invoice, lines });
      pdf.on('error', next);
      pdf.pipe(res);
      pdf.end();
    } catch (e) { next(e); }
  });

  router.post('/:id/payments', requirePermission('payments.record'), validate({ params: idParam, body: paymentBody }), async (req, res, next) => {
    try {
      let paymentId;
      await mongoose.connection.transaction(async (session) => {
        const invoice = await Invoice.findOneAndUpdate(
          {
            _id: req.params.id,
            tenantId: req.tenant.id,
            status: { $in: ['issued', 'partially_paid'] },
            balanceDueMinor: { $gte: req.body.amountMinor },
          },
          {
            $inc: { amountPaidMinor: req.body.amountMinor, balanceDueMinor: -req.body.amountMinor },
            $set: { status: 'partially_paid' },
          },
          { returnDocument: 'after', runValidators: true, session },
        );
        if (!invoice) {
          const exists = await Invoice.exists({ _id: req.params.id, tenantId: req.tenant.id }).session(session);
          if (!exists) throw notFound('Invoice not found');
          throw conflict('PAYMENT_EXCEEDS_BALANCE', 'Payment exceeds the invoice balance or the invoice is not payable');
        }
        if (invoice.balanceDueMinor === 0) {
          invoice.status = 'paid';
          await invoice.save({ session });
        }
        const [payment] = await Payment.create([{
          tenantId: req.tenant.id,
          invoiceId: invoice._id,
          customerId: invoice.customerId,
          amountMinor: req.body.amountMinor,
          currency: invoice.currency,
          paymentDate: utcDate(req.body.paymentDate) ?? new Date(),
          method: req.body.method,
          reference: req.body.reference,
          notes: req.body.notes,
          recordedBy: req.user.id,
        }], { session });
        await recordAudit({ tenantId: req.tenant.id, actorUserId: req.user.id, action: 'payment.recorded',
          entityType: 'payment', entityId: String(payment._id), requestId: req.id,
          metadata: { invoiceId: String(invoice._id), amountMinor: payment.amountMinor, currency: payment.currency } }, { session });
        paymentId = payment._id;
      });

      const payment = await Payment.findOne({ _id: paymentId, tenantId: req.tenant.id }).lean();
      res.status(201).json({ data: publicPayment(payment), meta: { requestId: req.id } });
    } catch (e) { next(e); }
  });

  return router;
}
