import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { badRequest, conflict, forbidden, notFound } from '../../shared/errors.js';
import { validate } from '../../shared/validate.js';
import { Membership } from '../memberships/membership.model.js';
import { PaymentTransaction } from './payment-transaction.model.js';
import { Plan } from './plan.model.js';
import { Subscription } from './subscription.model.js';
import { getSubscriptionAccess } from './billing.service.js';
import { hasPermission } from '../permissions/roles.js';
import { draftQuoteFlowPlans, quoteFlowProductCode } from './billing.constants.js';
import { recordAudit } from '../audit/audit.service.js';

const planRequestBody = z.object({
  planCode: z.string().trim().min(1).max(40),
}).strict();

const publicPayment = (payment) => ({
  id: String(payment._id),
  amountMinor: payment.amountMinor,
  currency: payment.currency,
  status: payment.status,
  provider: payment.provider,
  providerReference: payment.providerReference,
  paidAt: payment.paidAt,
  notes: payment.notes,
  createdAt: payment.createdAt,
});

async function getAuthorizedTenantId(req) {
  const tenantId = req.get('x-tenant-id');
  if (!tenantId) throw badRequest('TENANT_REQUIRED', 'X-Tenant-Id header is required');
  if (!mongoose.isValidObjectId(tenantId)) throw badRequest('INVALID_TENANT_ID', 'Invalid tenant identifier');

  const membership = await Membership.findOne({
    userId: req.user.id,
    tenantId,
    status: 'active',
  }).lean();
  if (!membership || !hasPermission(membership.role, 'billing.view')) {
    throw forbidden('NOT_A_MEMBER');
  }
  return tenantId;
}

async function getDraftPlanOptions() {
  const codes = draftQuoteFlowPlans.map((plan) => plan.code);
  const storedPlans = await Plan.find({
    productCode: quoteFlowProductCode,
    code: { $in: codes },
    billingInterval: 'month',
  }).sort({ version: -1 }).lean();
  const latestByCode = new Map();
  for (const plan of storedPlans) {
    if (!latestByCode.has(plan.code)) latestByCode.set(plan.code, plan);
  }

  return draftQuoteFlowPlans.flatMap((fallback) => {
    const stored = latestByCode.get(fallback.code);
    if (stored) {
      if (stored.status !== 'draft' || stored.isPublic) return [];
      return [{
        code: stored.code,
        name: stored.name,
        billingInterval: stored.billingInterval,
        priceMinor: stored.priceMinor,
        currency: stored.currency,
        status: stored.status,
        isPublic: stored.isPublic,
        version: stored.version,
      }];
    }
    return [{
      code: fallback.code,
      name: fallback.name,
      billingInterval: fallback.billingInterval,
      priceMinor: fallback.priceMinor,
      currency: fallback.currency,
      status: 'draft',
      isPublic: false,
      version: fallback.version,
    }];
  });
}

export function createBillingRouter() {
  const router = Router();

  router.get('/plans', async (req, res, next) => {
    try {
      await getAuthorizedTenantId(req);
      res.json({ data: await getDraftPlanOptions(), meta: { requestId: req.id } });
    } catch (error) { next(error); }
  });

  router.post('/plan-requests', validate({ body: planRequestBody }), async (req, res, next) => {
    try {
      const tenantId = await getAuthorizedTenantId(req);
      const plan = (await getDraftPlanOptions()).find((option) => option.code === req.body.planCode);
      if (!plan) throw notFound('This plan is not currently available for requests');
      const subscription = await Subscription.findOne({
        tenantId,
        productCode: quoteFlowProductCode,
        isCurrent: true,
      }).select('_id planSnapshot').lean();
      if (subscription?.planSnapshot.code === plan.code) {
        throw conflict('PLAN_ALREADY_SELECTED', 'This workspace is already on that plan');
      }

      await recordAudit({
        tenantId,
        actorUserId: req.user.id,
        action: 'billing.plan.requested',
        entityType: 'subscription',
        entityId: subscription ? String(subscription._id) : undefined,
        requestId: req.id,
        metadata: {
          planCode: plan.code,
          planName: plan.name,
          priceMinor: plan.priceMinor,
          currency: plan.currency,
          version: plan.version,
        },
      });
      res.status(202).json({
        data: { status: 'pending', planCode: plan.code, planName: plan.name },
        meta: { requestId: req.id },
      });
    } catch (error) { next(error); }
  });

  router.get('/', async (req, res, next) => {
    try {
      const tenantId = await getAuthorizedTenantId(req);

      const subscription = await Subscription.findOne({
        tenantId,
        productCode: quoteFlowProductCode,
        isCurrent: true,
      }).lean();
      const payments = subscription ? await PaymentTransaction.find({
        tenantId,
        subscriptionId: subscription._id,
      }).sort({ createdAt: -1 }).limit(50).lean() : [];
      const access = getSubscriptionAccess(subscription);

      res.json({
        data: {
          subscription: subscription ? {
            id: String(subscription._id),
            status: access.status,
            accessAllowed: access.accessAllowed,
            plan: subscription.planSnapshot,
            trialStartsAt: subscription.trialStartsAt,
            trialEndsAt: subscription.trialEndsAt,
            currentPeriodStart: subscription.currentPeriodStart,
            currentPeriodEnd: subscription.currentPeriodEnd,
            graceEndsAt: access.graceEndsAt ?? subscription.graceEndsAt,
            cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
          } : null,
          payments: payments.map(publicPayment),
        },
        meta: { requestId: req.id },
      });
    } catch (error) { next(error); }
  });

  return router;
}
