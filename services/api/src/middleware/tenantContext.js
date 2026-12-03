import mongoose from 'mongoose';
import { badRequest, forbidden } from '../shared/errors.js';
import { permissionsForRole } from '../modules/permissions/roles.js';
import { getSubscriptionAccess } from '../modules/billing/billing.service.js';

/**
 * The tenant ID in the X-Tenant-Id header is ONLY a selector. Access is granted
 * solely if an ACTIVE membership links req.user to an ACTIVE tenant.
 * Non-members, suspended tenants and non-existent tenants get the same 403.
 * findMembership({ userId, tenantId }) -> { role, tenantId: { status } } | null
 */
export function createTenantContext({ findMembership, findSubscription }) {
  return async (req, _res, next) => {
    try {
      const raw = req.get('x-tenant-id');
      if (!raw) throw badRequest('TENANT_REQUIRED', 'X-Tenant-Id header is required');
      if (!mongoose.isValidObjectId(raw)) throw badRequest('INVALID_TENANT_ID', 'Invalid tenant identifier');
      const membership = await findMembership({ userId: req.user.id, tenantId: raw });
      if (!membership || membership.tenantId?.status !== 'active') throw forbidden('NOT_A_MEMBER');
      if (findSubscription) {
        const subscription = await findSubscription({ tenantId: raw, productCode: 'quoteflow' });
        if (!getSubscriptionAccess(subscription).accessAllowed) {
          throw forbidden('SUBSCRIPTION_ACCESS_PAUSED', 'Subscription access is paused. Contact Established Media And Enterprises.');
        }
      }
      req.tenant = { id: String(raw), role: membership.role };
      req.permissions = permissionsForRole(membership.role);
      next();
    } catch (e) { next(e); }
  };
}
