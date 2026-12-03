import { Router } from 'express';
import { z } from 'zod';
import { requirePermission } from '../../middleware/requirePermission.js';
import { validate } from '../../shared/validate.js';
import { badRequest, conflict, notFound } from '../../shared/errors.js';
import { recordAudit } from '../audit/audit.service.js';
import { Tenant } from '../tenants/tenant.model.js';
import { CatalogueItem } from './catalogue.model.js';
import { createCataloguePdf } from './catalogue-pdf.js';
import { setPdfDownloadHeaders } from './document-pdf.js';

const catalogueBody = z.object({
  itemType: z.enum(['product', 'service']),
  code: z.string().trim().max(60).optional(),
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().max(2000).optional(),
  unit: z.string().trim().max(30).optional(),
  unitPriceMinor: z.number().int().min(0).max(9007199254740991),
  currency: z.string().trim().toUpperCase().length(3).optional(),
  taxCode: z.string().trim().max(30).optional(),
  taxRateBps: z.number().int().min(0).max(100000).optional(),
  status: z.enum(['active', 'archived']).optional(),
}).strict();

const idParam = z.object({ id: z.string().regex(/^[0-9a-fA-F]{24}$/) });
const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  status: z.enum(['active', 'archived']).optional(),
  itemType: z.enum(['product', 'service']).optional(),
  q: z.string().trim().max(160).optional(),
}).strict();
const cataloguePdfQuery = z.object({ ids: z.string().max(12500).optional() }).strict();

const publicFields = (item) => ({
  id: String(item._id),
  tenantId: String(item.tenantId),
  itemType: item.itemType,
  code: item.code,
  name: item.name,
  description: item.description,
  unit: item.unit,
  unitPriceMinor: item.unitPriceMinor,
  currency: item.currency,
  taxCode: item.taxCode,
  taxRateBps: item.taxRateBps,
  status: item.status,
  createdAt: item.createdAt,
  updatedAt: item.updatedAt,
});

export function createCatalogueRouter() {
  const router = Router();

  router.get('/items', requirePermission('catalogue.view'), validate({ query: listQuery }), async (req, res, next) => {
    try {
      const filter = { tenantId: req.tenant.id };
      if (req.query.status) filter.status = req.query.status;
      if (req.query.itemType) filter.itemType = req.query.itemType;
      if (req.query.q) filter.name = { $regex: req.query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
      const [items, total] = await Promise.all([
        CatalogueItem.find(filter).sort({ name: 1 }).skip((req.query.page - 1) * req.query.limit).limit(req.query.limit).lean(),
        CatalogueItem.countDocuments(filter),
      ]);
      res.json({ data: items.map(publicFields), meta: { requestId: req.id, page: req.query.page, limit: req.query.limit, total } });
    } catch (e) { next(e); }
  });

  router.post('/items', requirePermission('catalogue.create'), validate({ body: catalogueBody }), async (req, res, next) => {
    try {
      const item = await CatalogueItem.create({
        ...req.body,
        tenantId: req.tenant.id,
        currency: req.body.currency ?? req.tenant.currency ?? 'ZAR',
      });
      await recordAudit({ tenantId: item.tenantId, actorUserId: req.user.id, action: 'catalogue_item.created',
        entityType: 'catalogue_item', entityId: String(item._id), requestId: req.id });
      res.status(201).json({ data: publicFields(item), meta: { requestId: req.id } });
    } catch (e) {
      if (e?.code === 11000) return next(conflict('CATALOGUE_CODE_EXISTS', 'Catalogue code already exists'));
      next(e);
    }
  });

  router.get('/items/share-pdf', requirePermission('catalogue.view'), validate({ query: cataloguePdfQuery }), async (req, res, next) => {
    try {
      const itemIds = req.query.ids?.split(',').map((id) => id.toLowerCase());
      if (itemIds && (itemIds.length > 500
        || itemIds.some((id) => !/^[0-9a-f]{24}$/.test(id))
        || new Set(itemIds).size !== itemIds.length)) {
        throw badRequest('INVALID_CATALOGUE_SELECTION', 'Select up to 500 unique catalogue items');
      }

      const filter = { tenantId: req.tenant.id, status: 'active' };
      if (itemIds) filter._id = { $in: itemIds };
      const items = await CatalogueItem.find(filter).sort({ name: 1 }).lean();
      if (itemIds && items.length !== itemIds.length) {
        throw notFound('One or more selected catalogue items are unavailable');
      }
      if (!items.length) throw conflict('CATALOGUE_EMPTY', 'There are no active catalogue items to include');

      const tenant = await Tenant.findById(req.tenant.id)
        .select('name contactEmail contactPhone vatNumber')
        .lean();
      if (!tenant) throw notFound('Business not found');
      await recordAudit({
        tenantId: tenant._id,
        actorUserId: req.user.id,
        action: 'catalogue_item.share_pdf_created',
        entityType: 'catalogue',
        requestId: req.id,
        metadata: { itemCount: items.length, selection: itemIds ? 'selected' : 'all_active' },
      });

      setPdfDownloadHeaders(res, `${tenant.name}-catalogue`);
      const pdf = createCataloguePdf({ tenant, items });
      pdf.on('error', next);
      pdf.pipe(res);
      pdf.end();
    } catch (error) { next(error); }
  });

  router.get('/items/:id', requirePermission('catalogue.view'), validate({ params: idParam }), async (req, res, next) => {
    try {
      const item = await CatalogueItem.findOne({ _id: req.params.id, tenantId: req.tenant.id }).lean();
      if (!item) throw notFound('Catalogue item not found');
      res.json({ data: publicFields(item), meta: { requestId: req.id } });
    } catch (e) { next(e); }
  });

  router.patch('/items/:id', requirePermission('catalogue.edit'), validate({ params: idParam, body: catalogueBody.partial() }), async (req, res, next) => {
    try {
      const item = await CatalogueItem.findOneAndUpdate(
        { _id: req.params.id, tenantId: req.tenant.id },
        { $set: req.body },
        { returnDocument: 'after', runValidators: true },
      );
      if (!item) throw notFound('Catalogue item not found');
      await recordAudit({ tenantId: item.tenantId, actorUserId: req.user.id, action: 'catalogue_item.updated',
        entityType: 'catalogue_item', entityId: String(item._id), requestId: req.id, metadata: { fields: Object.keys(req.body) } });
      res.json({ data: publicFields(item), meta: { requestId: req.id } });
    } catch (e) {
      if (e?.code === 11000) return next(conflict('CATALOGUE_CODE_EXISTS', 'Catalogue code already exists'));
      next(e);
    }
  });

  return router;
}
