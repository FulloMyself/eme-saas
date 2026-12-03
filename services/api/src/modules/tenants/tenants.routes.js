import { Router } from 'express';
import { z } from 'zod';
import { Tenant } from './tenant.model.js';
import { requirePermission } from '../../middleware/requirePermission.js';
import { validate } from '../../shared/validate.js';
import { conflict, notFound } from '../../shared/errors.js';
import { recordAudit } from '../audit/audit.service.js';

const publicFields = (t) => ({
  id: String(t._id), name: t.name, country: t.country, currency: t.currency, timezone: t.timezone,
  contactEmail: t.contactEmail, contactPhone: t.contactPhone, vatNumber: t.vatNumber,
  registrationNumber: t.registrationNumber, businessAddress: t.businessAddress,
});

const address = z.object({
  line1: z.string().trim().max(160).optional(),
  line2: z.string().trim().max(160).optional(),
  city: z.string().trim().max(100).optional(),
  province: z.string().trim().max(100).optional(),
  postalCode: z.string().trim().max(20).optional(),
  country: z.string().trim().max(100).optional(),
}).strict();
const updateBody = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  contactEmail: z.union([
    z.string().trim().toLowerCase().email().max(254),
    z.literal(''),
  ]).optional(),
  contactPhone: z.string().trim().max(40).optional(),
  vatNumber: z.string().trim().max(20).optional(),
  registrationNumber: z.string().trim().regex(/^(?:\d{4}|CK\d{4})\/\d{6}\/\d{2}$/i).transform((value) => value.toUpperCase()).optional(),
  businessAddress: address.optional(),
}).strict();

/** Mounted behind authenticate + tenantContext. The tenant ALWAYS comes from req.tenant.id. */
export function createTenantsRouter() {
  const router = Router();

  router.get('/', requirePermission('tenant.view'), async (req, res, next) => {
    try {
      const tenant = await Tenant.findOne({ _id: req.tenant.id });
      if (!tenant) throw notFound('Business not found');
      res.json({ tenant: publicFields(tenant), role: req.tenant.role });
    } catch (e) { next(e); }
  });

  router.patch('/', requirePermission('tenant.manage'), validate({ body: updateBody }), async (req, res, next) => {
    try {
      const current = await Tenant.findById(req.tenant.id).select('registrationNumber').lean();
      if (!current) throw notFound('Business not found');
      if (current.registrationNumber && req.body.registrationNumber
        && current.registrationNumber !== req.body.registrationNumber) {
        throw conflict('REGISTRATION_NUMBER_LOCKED', 'The business registration number cannot be changed once saved');
      }

      const filter = { _id: req.tenant.id };
      if (req.body.registrationNumber && !current.registrationNumber) {
        filter.$or = [
          { registrationNumber: { $exists: false } },
          { registrationNumber: null },
          { registrationNumber: '' },
        ];
      }
      const tenant = await Tenant.findOneAndUpdate(filter, { $set: req.body }, { new: true, runValidators: true });
      if (!tenant) {
        const latest = await Tenant.findById(req.tenant.id).select('registrationNumber').lean();
        if (!latest) throw notFound('Business not found');
        if (req.body.registrationNumber && latest.registrationNumber !== req.body.registrationNumber) {
          throw conflict('REGISTRATION_NUMBER_LOCKED', 'The business registration number cannot be changed once saved');
        }
        throw conflict('BUSINESS_PROFILE_CHANGED', 'Business details changed while you were saving. Reload and try again');
      }
      await recordAudit({ tenantId: tenant._id, actorUserId: req.user.id, action: 'tenant.updated',
        entityType: 'tenant', entityId: String(tenant._id), requestId: req.id, metadata: { fields: Object.keys(req.body) } });
      res.json({ tenant: publicFields(tenant) });
    } catch (e) { next(e); }
  });

  return router;
}
