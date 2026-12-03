import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { requirePermission } from '../../middleware/requirePermission.js';
import { validate } from '../../shared/validate.js';
import { badRequest, conflict, forbidden, notFound } from '../../shared/errors.js';
import { recordAudit } from '../audit/audit.service.js';
import { Tenant } from '../tenants/tenant.model.js';
import { Customer } from './customer.model.js';
import { CatalogueItem } from './catalogue.model.js';
import { Quotation } from './quotation.model.js';
import { QuotationItem } from './quotation-item.model.js';
import { DocumentSequence } from './document-sequence.model.js';
import { createDocumentPdf, setPdfDownloadHeaders } from './document-pdf.js';

const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const lineBody = z.object({
  catalogueItemId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
  description: z.string().trim().min(1).max(2000).optional(),
  quantity: z.number().positive().max(1000000000),
  unitPriceMinor: z.number().int().min(0).optional(),
  discountMinor: z.number().int().min(0).default(0),
  taxRateBps: z.number().int().min(0).max(100000).optional(),
}).strict().refine((line) => line.catalogueItemId || line.description, {
  message: 'Each line requires catalogueItemId or description',
}).refine((line) => Math.abs(line.quantity * 10000 - Math.round(line.quantity * 10000)) < 1e-8, {
  message: 'Quantity must have at most four decimal places',
});

const createBody = z.object({
  customerId: z.string().regex(/^[0-9a-fA-F]{24}$/),
  issueDate: dateOnly.optional(),
  validUntil: dateOnly.optional(),
  currency: z.string().trim().toUpperCase().length(3).optional(),
  discountMinor: z.number().int().min(0).default(0),
  notes: z.string().trim().max(4000).optional(),
  terms: z.string().trim().max(4000).optional(),
  lines: z.array(lineBody).min(1).max(200),
}).strict();
const updateBody = createBody.extend({ discountMinor: z.number().int().min(0).optional() }).partial().refine((body) => Object.keys(body).length > 0, {
  message: 'Provide at least one field to update',
});

const idParam = z.object({ id: z.string().regex(/^[0-9a-fA-F]{24}$/) });
const statusBody = z.object({
  status: z.enum(['sent', 'accepted', 'declined', 'expired', 'cancelled']),
}).strict();
const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  status: z.enum(['draft', 'sent', 'accepted', 'declined', 'expired', 'cancelled']).optional(),
}).strict();

function dateOnlyToUtc(value) {
  if (!value) return undefined;
  return new Date(`${value}T00:00:00.000Z`);
}

async function resolveLines(lines, tenantId, session) {
  const resolvedLines = [];
  for (const [index, line] of lines.entries()) {
    let catalogue = null;
    if (line.catalogueItemId) {
      catalogue = await CatalogueItem.findOne({ _id: line.catalogueItemId, tenantId, status: 'active' }).session(session).lean();
      if (!catalogue) throw notFound('Catalogue item not found');
    }
    const unitPriceMinor = line.unitPriceMinor ?? catalogue?.unitPriceMinor;
    if (!Number.isInteger(unitPriceMinor) || unitPriceMinor < 0) throw badRequest('INVALID_LINE_PRICE', 'Each line needs a valid integer unit price');
    const discountMinor = line.discountMinor ?? 0;
    const netMinor = Math.round(line.quantity * unitPriceMinor) - discountMinor;
    if (netMinor < 0) throw badRequest('INVALID_LINE_DISCOUNT', 'Line discount exceeds the line subtotal');
    const taxRateBps = line.taxRateBps ?? catalogue?.taxRateBps ?? 0;
    const taxAmountMinor = Math.round(netMinor * taxRateBps / 10000);
    resolvedLines.push({
      position: index + 1,
      catalogueItemId: catalogue?._id ?? null,
      description: line.description ?? catalogue?.description ?? catalogue?.name,
      quantity: line.quantity,
      unit: catalogue?.unit,
      unitPriceMinor,
      discountMinor,
      taxCode: catalogue?.taxCode,
      taxRateBps,
      taxAmountMinor,
      lineTotalMinor: netMinor + taxAmountMinor,
    });
  }
  return resolvedLines;
}

function calculateTotals(lines, documentDiscountMinor) {
  const subtotalMinor = lines.reduce((sum, item) => sum + Math.round(item.quantity * item.unitPriceMinor), 0);
  const lineDiscountMinor = lines.reduce((sum, item) => sum + item.discountMinor, 0);
  const taxTotalMinor = lines.reduce((sum, item) => sum + item.taxAmountMinor, 0);
  const totalMinor = subtotalMinor - lineDiscountMinor - documentDiscountMinor + taxTotalMinor;
  if (totalMinor < 0) throw badRequest('INVALID_QUOTATION_DISCOUNT', 'Quotation discount exceeds the subtotal');
  return { subtotalMinor, lineDiscountMinor, taxTotalMinor, totalMinor };
}

const publicQuotation = (q, lines) => ({
  id: String(q._id),
  tenantId: String(q.tenantId),
  customerId: String(q.customerId),
  quotationNumber: q.quotationNumber,
  sequenceNumber: q.sequenceNumber,
  status: q.status,
  issueDate: q.issueDate,
  validUntil: q.validUntil,
  currency: q.currency,
  subtotalMinor: q.subtotalMinor,
  discountMinor: q.discountMinor,
  documentDiscountMinor: q.documentDiscountMinor ?? (lines
    ? Math.max(0, q.discountMinor - lines.reduce((sum, line) => sum + line.discountMinor, 0))
    : 0),
  taxTotalMinor: q.taxTotalMinor,
  totalMinor: q.totalMinor,
  customerSnapshot: q.customerSnapshot,
  businessSnapshot: q.businessSnapshot,
  notes: q.notes,
  terms: q.terms,
  sentAt: q.sentAt,
  acceptedAt: q.acceptedAt,
  declinedAt: q.declinedAt,
  createdAt: q.createdAt,
  updatedAt: q.updatedAt,
});

export function createQuotationsRouter() {
  const router = Router();

  router.get('/', requirePermission('quotations.view'), validate({ query: listQuery }), async (req, res, next) => {
    try {
      const filter = { tenantId: req.tenant.id };
      if (req.query.status) filter.status = req.query.status;
      const [quotations, total] = await Promise.all([
        Quotation.find(filter).sort({ issueDate: -1, createdAt: -1 }).skip((req.query.page - 1) * req.query.limit).limit(req.query.limit).lean(),
        Quotation.countDocuments(filter),
      ]);
      res.json({ data: quotations.map(publicQuotation), meta: { requestId: req.id, page: req.query.page, limit: req.query.limit, total } });
    } catch (e) { next(e); }
  });

  router.post('/', requirePermission('quotations.create'), validate({ body: createBody }), async (req, res, next) => {
    let result;
    try {
      await mongoose.connection.transaction(async (session) => {
        const tenant = await Tenant.findOne({ _id: req.tenant.id }).session(session).lean();
        if (!tenant) throw forbidden('NOT_A_MEMBER');
        const customer = await Customer.findOne({ _id: req.body.customerId, tenantId: req.tenant.id }).session(session).lean();
        if (!customer) throw notFound('Customer not found');

        const resolvedLines = await resolveLines(req.body.lines, req.tenant.id, session);

        const sequence = await DocumentSequence.findOneAndUpdate(
          { tenantId: req.tenant.id, documentType: 'quotation' },
          [
            {
              $set: {
                tenantId: req.tenant.id,
                documentType: 'quotation',
                prefix: { $ifNull: ['$prefix', 'Q'] },
                padding: { $ifNull: ['$padding', 4] },
                nextNumber: { $add: [{ $ifNull: ['$nextNumber', 0] }, 1] },
              },
            },
          ],
          { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true, session, updatePipeline: true },
        );
        const sequenceNumber = sequence.nextNumber;
        const quotationNumber = `${sequence.prefix}-${new Date().getUTCFullYear()}-${String(sequenceNumber).padStart(sequence.padding, '0')}`;

        const totals = calculateTotals(resolvedLines, req.body.discountMinor);

        const issueDate = dateOnlyToUtc(req.body.issueDate) ?? new Date();
        const validUntil = dateOnlyToUtc(req.body.validUntil);
        if (validUntil && validUntil < issueDate) throw badRequest('INVALID_DATE_RANGE', 'validUntil cannot be before issueDate');
        const [quotation] = await Quotation.create([{
          tenantId: req.tenant.id,
          customerId: customer._id,
          quotationNumber,
          sequenceNumber,
          issueDate,
          validUntil,
          currency: req.body.currency ?? tenant.currency,
          subtotalMinor: totals.subtotalMinor,
          discountMinor: totals.lineDiscountMinor + req.body.discountMinor,
          documentDiscountMinor: req.body.discountMinor,
          taxTotalMinor: totals.taxTotalMinor,
          totalMinor: totals.totalMinor,
          customerSnapshot: {
            displayName: customer.displayName,
            legalName: customer.legalName,
            email: customer.email,
            phone: customer.phone,
            billingAddress: customer.billingAddress,
          },
          businessSnapshot: {
            name: tenant.name,
            contactEmail: tenant.contactEmail,
            contactPhone: tenant.contactPhone,
            vatNumber: tenant.vatNumber,
          },
          notes: req.body.notes,
          terms: req.body.terms,
          createdBy: req.user.id,
        }], { session });
        await QuotationItem.create(resolvedLines.map((line) => ({ ...line, tenantId: req.tenant.id, quotationId: quotation._id })), { session });
        await recordAudit({ tenantId: req.tenant.id, actorUserId: req.user.id, action: 'quotation.created',
          entityType: 'quotation', entityId: String(quotation._id), requestId: req.id,
          metadata: { quotationNumber } }, { session });
        result = quotation;
      });
      res.status(201).json({ data: publicQuotation(result), meta: { requestId: req.id } });
    } catch (e) {
      if (e?.code === 11000) return next(conflict('DOCUMENT_NUMBER_CONFLICT', 'Quotation number conflict; retry'));
      next(e);
    }
  });

  router.patch('/:id', requirePermission('quotations.edit'), validate({ params: idParam, body: updateBody }), async (req, res, next) => {
    try {
      let updated;
      await mongoose.connection.transaction(async (session) => {
        const quotation = await Quotation.findOne({
          _id: req.params.id,
          tenantId: req.tenant.id,
          status: 'draft',
        }).session(session);
        if (!quotation) {
          const exists = await Quotation.exists({ _id: req.params.id, tenantId: req.tenant.id }).session(session);
          if (!exists) throw notFound('Quotation not found');
          throw conflict('QUOTATION_NOT_EDITABLE', 'Only draft quotations can be edited');
        }

        const tenant = await Tenant.findOne({ _id: req.tenant.id }).session(session).lean();
        if (!tenant) throw forbidden('NOT_A_MEMBER');
        const customerId = req.body.customerId ?? String(quotation.customerId);
        const customer = await Customer.findOne({ _id: customerId, tenantId: req.tenant.id }).session(session).lean();
        if (!customer) throw notFound('Customer not found');
        const currentLines = await QuotationItem.find({
          tenantId: req.tenant.id,
          quotationId: quotation._id,
        }).sort({ position: 1 }).session(session).lean();
        const lines = req.body.lines
          ? await resolveLines(req.body.lines, req.tenant.id, session)
          : currentLines;
        if (!lines.length) throw conflict('QUOTATION_HAS_NO_LINES', 'Quotation must have at least one line');

        const lineDiscountMinor = currentLines.reduce((sum, item) => sum + item.discountMinor, 0);
        const savedDocumentDiscount = quotation.documentDiscountMinor
          ?? Math.max(0, quotation.discountMinor - lineDiscountMinor);
        const documentDiscountMinor = req.body.discountMinor ?? savedDocumentDiscount;
        const totals = calculateTotals(lines, documentDiscountMinor);
        const issueDate = dateOnlyToUtc(req.body.issueDate) ?? quotation.issueDate;
        const validUntil = dateOnlyToUtc(req.body.validUntil) ?? quotation.validUntil;
        if (validUntil && validUntil < issueDate) throw badRequest('INVALID_DATE_RANGE', 'validUntil cannot be before issueDate');

        updated = await Quotation.findOneAndUpdate(
          { _id: quotation._id, tenantId: req.tenant.id, status: 'draft' },
          {
            $set: {
              customerId: customer._id,
              issueDate,
              validUntil,
              currency: req.body.currency ?? quotation.currency,
              subtotalMinor: totals.subtotalMinor,
              discountMinor: totals.lineDiscountMinor + documentDiscountMinor,
              documentDiscountMinor,
              taxTotalMinor: totals.taxTotalMinor,
              totalMinor: totals.totalMinor,
              customerSnapshot: {
                displayName: customer.displayName,
                legalName: customer.legalName,
                email: customer.email,
                phone: customer.phone,
                billingAddress: customer.billingAddress,
              },
              businessSnapshot: {
                name: tenant.name,
                contactEmail: tenant.contactEmail,
                contactPhone: tenant.contactPhone,
                vatNumber: tenant.vatNumber,
              },
              ...(req.body.notes !== undefined ? { notes: req.body.notes } : {}),
              ...(req.body.terms !== undefined ? { terms: req.body.terms } : {}),
            },
          },
          { returnDocument: 'after', runValidators: true, session },
        );
        if (!updated) throw conflict('QUOTATION_NOT_EDITABLE', 'Quotation is no longer a draft');

        if (req.body.lines) {
          await QuotationItem.deleteMany({ tenantId: req.tenant.id, quotationId: quotation._id }).session(session);
          await QuotationItem.create(lines.map((item) => ({
            ...item,
            tenantId: req.tenant.id,
            quotationId: quotation._id,
          })), { session });
        }
        await recordAudit({ tenantId: req.tenant.id, actorUserId: req.user.id, action: 'quotation.updated',
          entityType: 'quotation', entityId: String(quotation._id), requestId: req.id,
          metadata: { fields: Object.keys(req.body) } }, { session });
      });
      res.json({ data: publicQuotation(updated), meta: { requestId: req.id } });
    } catch (e) { next(e); }
  });

  router.get('/:id', requirePermission('quotations.view'), validate({ params: idParam }), async (req, res, next) => {
    try {
      const quotation = await Quotation.findOne({ _id: req.params.id, tenantId: req.tenant.id }).lean();
      if (!quotation) throw notFound('Quotation not found');
      const lines = await QuotationItem.find({ tenantId: req.tenant.id, quotationId: quotation._id }).sort({ position: 1 }).lean();
      res.json({ data: { ...publicQuotation(quotation, lines), lines }, meta: { requestId: req.id } });
    } catch (e) { next(e); }
  });

  router.get('/:id/pdf', requirePermission('quotations.view'), validate({ params: idParam }), async (req, res, next) => {
    try {
      const quotation = await Quotation.findOne({ _id: req.params.id, tenantId: req.tenant.id }).lean();
      if (!quotation) throw notFound('Quotation not found');
      const lines = await QuotationItem.find({ tenantId: req.tenant.id, quotationId: quotation._id }).sort({ position: 1 }).lean();
      setPdfDownloadHeaders(res, quotation.quotationNumber);
      const pdf = createDocumentPdf({ kind: 'quotation', document: quotation, lines });
      pdf.on('error', next);
      pdf.pipe(res);
      pdf.end();
    } catch (e) { next(e); }
  });

  router.patch('/:id/status', requirePermission('quotations.edit'), validate({ params: idParam, body: statusBody }), async (req, res, next) => {
    try {
      const allowed = {
        draft: ['sent', 'cancelled'],
        sent: ['accepted', 'declined', 'expired', 'cancelled'],
      };
      const $set = { status: req.body.status };
      const now = new Date();
      if (req.body.status === 'sent') $set.sentAt = now;
      if (req.body.status === 'accepted') $set.acceptedAt = now;
      if (req.body.status === 'declined') $set.declinedAt = now;

      const current = await Quotation.findOne({ _id: req.params.id, tenantId: req.tenant.id }).lean();
      if (!current) throw notFound('Quotation not found');
      if (!allowed[current.status]?.includes(req.body.status)) {
        throw conflict('INVALID_STATUS_TRANSITION', `Cannot change quotation from ${current.status} to ${req.body.status}`);
      }
      const quotation = await Quotation.findOneAndUpdate(
        { _id: req.params.id, tenantId: req.tenant.id, status: current.status },
        { $set },
        { returnDocument: 'after', runValidators: true },
      );
      if (!quotation) throw conflict('STATUS_CHANGED', 'Quotation status changed; retry');
      await recordAudit({ tenantId: req.tenant.id, actorUserId: req.user.id, action: `quotation.${req.body.status}`,
        entityType: 'quotation', entityId: String(quotation._id), requestId: req.id });
      res.json({ data: publicQuotation(quotation), meta: { requestId: req.id } });
    } catch (e) { next(e); }
  });

  return router;
}
