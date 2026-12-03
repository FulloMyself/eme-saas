import { Router } from 'express';
import { z } from 'zod';
import { requirePermission } from '../../middleware/requirePermission.js';
import { validate } from '../../shared/validate.js';
import { notFound } from '../../shared/errors.js';
import { recordAudit } from '../audit/audit.service.js';
import { Customer } from './customer.model.js';

const address = z.object({
  line1: z.string().trim().max(160).optional(),
  line2: z.string().trim().max(160).optional(),
  city: z.string().trim().max(100).optional(),
  province: z.string().trim().max(100).optional(),
  postalCode: z.string().trim().max(20).optional(),
  country: z.string().trim().max(100).optional(),
}).strict();

const optionalText = z.string().trim().max(2000);
const customerBody = z.object({
  customerType: z.enum(['individual', 'business']),
  displayName: z.string().trim().min(1).max(160),
  legalName: z.string().trim().max(160).optional(),
  email: z.string().trim().toLowerCase().email().max(254).optional(),
  phone: z.string().trim().max(40).optional(),
  billingAddress: address.optional(),
  deliveryAddress: address.optional(),
  registrationNumber: z.string().trim().max(60).optional(),
  vatNumber: z.string().trim().max(20).optional(),
  notes: optionalText.optional(),
}).strict();

const customerPatch = customerBody.partial().extend({
  email: z.union([
    z.string().trim().toLowerCase().email().max(254),
    z.literal(''),
  ]).optional(),
  status: z.enum(['active', 'archived']).optional(),
});
const idParam = z.object({ id: z.string().regex(/^[0-9a-fA-F]{24}$/) });
const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  status: z.enum(['active', 'archived']).optional(),
  q: z.string().trim().max(160).optional(),
}).strict();

const publicFields = (c) => ({
  id: String(c._id),
  tenantId: String(c.tenantId),
  customerType: c.customerType,
  displayName: c.displayName,
  legalName: c.legalName,
  email: c.email,
  phone: c.phone,
  billingAddress: c.billingAddress,
  deliveryAddress: c.deliveryAddress,
  registrationNumber: c.registrationNumber,
  vatNumber: c.vatNumber,
  notes: c.notes,
  status: c.status,
  createdAt: c.createdAt,
  updatedAt: c.updatedAt,
});

export function createCustomersRouter() {
  const router = Router();

  router.get('/', requirePermission('customers.view'), validate({ query: listQuery }), async (req, res, next) => {
    try {
      const filter = { tenantId: req.tenant.id };
      if (req.query.status) filter.status = req.query.status;
      if (req.query.q) filter.displayName = { $regex: req.query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
      const [customers, total] = await Promise.all([
        Customer.find(filter).sort({ displayName: 1 }).skip((req.query.page - 1) * req.query.limit).limit(req.query.limit).lean(),
        Customer.countDocuments(filter),
      ]);
      res.json({
        data: customers.map(publicFields),
        meta: { requestId: req.id, page: req.query.page, limit: req.query.limit, total },
      });
    } catch (e) { next(e); }
  });

  router.post('/', requirePermission('customers.create'), validate({ body: customerBody }), async (req, res, next) => {
    try {
      const customer = await Customer.create({ ...req.body, tenantId: req.tenant.id, createdBy: req.user.id });
      await recordAudit({ tenantId: customer.tenantId, actorUserId: req.user.id, action: 'customer.created',
        entityType: 'customer', entityId: String(customer._id), requestId: req.id });
      res.status(201).json({ data: publicFields(customer), meta: { requestId: req.id } });
    } catch (e) { next(e); }
  });

  router.get('/:id', requirePermission('customers.view'), validate({ params: idParam }), async (req, res, next) => {
    try {
      const customer = await Customer.findOne({ _id: req.params.id, tenantId: req.tenant.id }).lean();
      if (!customer) throw notFound('Customer not found');
      res.json({ data: publicFields(customer), meta: { requestId: req.id } });
    } catch (e) { next(e); }
  });

  router.patch('/:id', requirePermission('customers.edit'), validate({ params: idParam, body: customerPatch }), async (req, res, next) => {
    try {
      const customer = await Customer.findOneAndUpdate(
        { _id: req.params.id, tenantId: req.tenant.id },
        { $set: req.body },
        { returnDocument: 'after', runValidators: true },
      );
      if (!customer) throw notFound('Customer not found');
      await recordAudit({ tenantId: customer.tenantId, actorUserId: req.user.id, action: 'customer.updated',
        entityType: 'customer', entityId: String(customer._id), requestId: req.id, metadata: { fields: Object.keys(req.body) } });
      res.json({ data: publicFields(customer), meta: { requestId: req.id } });
    } catch (e) { next(e); }
  });

  return router;
}
