import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { validate } from '../../shared/validate.js';
import { conflict, forbidden, notFound } from '../../shared/errors.js';
import { recordAudit } from '../audit/audit.service.js';
import { AuditLog } from '../audit/audit.model.js';
import { Membership } from '../memberships/membership.model.js';
import { Session } from '../auth/session.model.js';
import { Tenant } from '../tenants/tenant.model.js';
import { User } from '../users/user.model.js';
import { Plan } from '../billing/plan.model.js';
import { Subscription } from '../billing/subscription.model.js';
import { PaymentTransaction } from '../billing/payment-transaction.model.js';
import {
  addDays,
  draftQuoteFlowPlans,
  graceDurationDays,
  quoteFlowProductCode,
} from '../billing/billing.constants.js';
import {
  createTrialSubscription,
  ensureTrialPlan,
  getSubscriptionAccess,
  planSnapshot,
} from '../billing/billing.service.js';

const listQuery = z.object({
  q: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
}).strict();
const billingQuery = z.object({
  q: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
}).strict();
const idParams = z.object({ id: z.string().regex(/^[0-9a-f]{24}$/i) }).strict();
const tenantStatusBody = z.object({ status: z.enum(['active', 'suspended']) }).strict();
const userStatusBody = z.object({ status: z.enum(['active', 'disabled']) }).strict();
const subscriptionStatusBody = z.object({
  status: z.enum(['active', 'past_due', 'suspended', 'cancelled']),
}).strict();
const subscriptionPaymentBody = z.object({
  planId: z.string().regex(/^[0-9a-f]{24}$/i),
  amountMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  reference: z.string().trim().min(1).max(160),
  notes: z.string().trim().max(1000).optional(),
  idempotencyKey: z.string().trim().min(16).max(160),
}).strict();

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const publicTenant = (tenant, memberCount) => ({
  id: String(tenant._id),
  name: tenant.name,
  contactEmail: tenant.contactEmail,
  status: tenant.status,
  country: tenant.country,
  createdAt: tenant.createdAt,
  memberCount,
});
const publicUser = (user, workspaceCount, protectedEmails) => ({
  id: String(user._id),
  name: user.name,
  email: user.email,
  status: user.status,
  platformAdmin: protectedEmails.has(user.email.toLowerCase()),
  lastLoginAt: user.lastLoginAt,
  createdAt: user.createdAt,
  workspaceCount,
});

async function getRecentActivity() {
  const events = await AuditLog.find({})
    .sort({ occurredAt: -1 })
    .limit(12)
    .select('tenantId actorUserId action entityType entityId occurredAt')
    .lean();
  const tenantIds = events.flatMap((event) => [
    ...(event.tenantId ? [String(event.tenantId)] : []),
    ...(event.entityType === 'tenant' && event.entityId ? [event.entityId] : []),
  ]);
  const actorIds = events.map((event) => event.actorUserId).filter(Boolean);
  const [tenants, users] = await Promise.all([
    Tenant.find({ _id: { $in: tenantIds } }).select('name').lean(),
    User.find({ _id: { $in: actorIds } }).select('name').lean(),
  ]);
  const tenantById = new Map(tenants.map((tenant) => [String(tenant._id), tenant.name]));
  const userById = new Map(users.map((user) => [String(user._id), user.name]));

  return events.map((event) => ({
    id: String(event._id),
    title: event.action.split('.').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' '),
    entityType: event.entityType ?? 'event',
    resourceName: event.entityType === 'tenant' ? tenantById.get(event.entityId) : undefined,
    tenantName: event.tenantId
      ? tenantById.get(String(event.tenantId)) ?? 'Workspace'
      : event.entityType === 'tenant' ? tenantById.get(event.entityId) ?? 'Workspace' : 'EME Platform',
    actorName: userById.get(String(event.actorUserId)) ?? 'System',
    occurredAt: event.occurredAt,
  }));
}

async function getBillingMetrics() {
  const now = new Date();
  const last30Days = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const [subscriptions, tenantCount, collected] = await Promise.all([
    Subscription.find({ productCode: quoteFlowProductCode, isCurrent: true })
      .select('tenantId status trialEndsAt graceEndsAt').lean(),
    Tenant.countDocuments({ status: { $ne: 'closed' } }),
    PaymentTransaction.aggregate([
      { $match: { purpose: 'subscription', status: 'succeeded', currency: 'ZAR', paidAt: { $gte: last30Days } } },
      { $group: { _id: null, totalMinor: { $sum: '$amountMinor' } } },
    ]),
  ]);
  const counts = { active: 0, trialing: 0, pastDue: 0, suspended: 0, cancelled: 0 };
  for (const subscription of subscriptions) {
    const status = getSubscriptionAccess(subscription, now).status;
    if (subscription.status === 'cancelled') counts.cancelled += 1;
    else if (status === 'active') counts.active += 1;
    else if (status === 'trialing') counts.trialing += 1;
    else if (status === 'past_due' || status === 'grace_period') counts.pastDue += 1;
    else if (status === 'suspended') counts.suspended += 1;
  }
  return {
    totalSubscriptions: subscriptions.length,
    activeSubscriptionCount: counts.active,
    trialingSubscriptionCount: counts.trialing,
    pastDueSubscriptionCount: counts.pastDue,
    suspendedSubscriptionCount: counts.suspended,
    cancelledSubscriptionCount: counts.cancelled,
    unassignedTenantCount: Math.max(0, tenantCount - subscriptions.length),
    collectedLast30DaysMinor: collected[0]?.totalMinor ?? 0,
    currency: 'ZAR',
  };
}

const publicPlan = (plan) => ({
  id: String(plan._id),
  productCode: plan.productCode,
  code: plan.code,
  name: plan.name,
  billingInterval: plan.billingInterval,
  priceMinor: plan.priceMinor,
  currency: plan.currency,
  status: plan.status,
  isPublic: plan.isPublic,
  version: plan.version,
});

const publicSubscription = (subscription, tenant) => {
  const access = getSubscriptionAccess(subscription);
  return {
    id: String(subscription._id),
    tenantId: String(tenant._id),
    tenantName: tenant.name,
    status: subscription.status === 'cancelled' ? 'cancelled' : access.status,
    planName: subscription.planSnapshot.name,
    billingInterval: subscription.planSnapshot.billingInterval,
    planId: String(subscription.planId),
    priceMinor: subscription.planSnapshot.priceMinor,
    currency: subscription.planSnapshot.currency,
    trialEndsAt: subscription.trialEndsAt,
    graceEndsAt: access.graceEndsAt ?? subscription.graceEndsAt,
    currentPeriodEnd: subscription.currentPeriodEnd,
    accessAllowed: access.accessAllowed,
  };
};

function addBillingPeriod(start, interval) {
  const next = new Date(start);
  const originalDay = next.getUTCDate();
  next.setUTCDate(1);
  next.setUTCMonth(next.getUTCMonth() + (interval === 'year' ? 12 : 1));
  const lastDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
  next.setUTCDate(Math.min(originalDay, lastDay));
  return next;
}

export function createPlatformAdminRouter({ platformAdminEmails }) {
  const router = Router();
  const protectedEmails = new Set(platformAdminEmails);

  router.get('/overview', async (_req, res, next) => {
    try {
      const last30Days = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const [
        tenantCount, activeTenantCount, suspendedTenantCount, closedTenantCount, newTenantCount,
        userCount, activeUserCount, disabledUserCount, recentActivity, billing,
      ] = await Promise.all([
        Tenant.countDocuments(),
        Tenant.countDocuments({ status: 'active' }),
        Tenant.countDocuments({ status: 'suspended' }),
        Tenant.countDocuments({ status: 'closed' }),
        Tenant.countDocuments({ createdAt: { $gte: last30Days } }),
        User.countDocuments(),
        User.countDocuments({ status: 'active' }),
        User.countDocuments({ status: 'disabled' }),
        getRecentActivity(),
        getBillingMetrics(),
      ]);
      res.json({
        data: {
          tenantCount,
          activeTenantCount,
          suspendedTenantCount,
          closedTenantCount,
          newTenantCount,
          userCount,
          activeUserCount,
          disabledUserCount,
          billing,
          recentActivity,
        },
      });
    } catch (error) { next(error); }
  });

  router.get('/tenants', validate({ query: listQuery }), async (req, res, next) => {
    try {
      const { q, page, limit } = req.query;
      const filter = q ? {
        $or: [
          { name: new RegExp(escapeRegex(q), 'i') },
          { contactEmail: new RegExp(escapeRegex(q), 'i') },
        ],
      } : {};
      const [tenants, total] = await Promise.all([
        Tenant.find(filter).select('name contactEmail status country createdAt').sort({ createdAt: -1 })
          .skip((page - 1) * limit).limit(limit).lean(),
        Tenant.countDocuments(filter),
      ]);
      const tenantIds = tenants.map((tenant) => tenant._id);
      const memberships = await Membership.aggregate([
        { $match: { tenantId: { $in: tenantIds }, status: 'active' } },
        { $group: { _id: '$tenantId', count: { $sum: 1 } } },
      ]);
      const memberCountByTenant = new Map(memberships.map((entry) => [String(entry._id), entry.count]));
      res.json({
        data: tenants.map((tenant) => publicTenant(tenant, memberCountByTenant.get(String(tenant._id)) ?? 0)),
        meta: { total, page, limit },
      });
    } catch (error) { next(error); }
  });

  router.patch('/tenants/:id/status', validate({ params: idParams, body: tenantStatusBody }), async (req, res, next) => {
    try {
      const current = await Tenant.findById(req.params.id).lean();
      if (!current) throw notFound('Workspace not found');
      if (current.status === 'closed' && req.body.status !== 'closed') {
        throw conflict('WORKSPACE_CLOSED', 'Closed workspaces cannot be reactivated from this console');
      }
      if (current.status === req.body.status) {
        return res.json({ data: publicTenant(current, undefined) });
      }
      let updated;
      await mongoose.connection.transaction(async (session) => {
        updated = await Tenant.findOneAndUpdate(
          { _id: current._id, status: current.status },
          { $set: { status: req.body.status } },
          { new: true, runValidators: true, session },
        );
        if (!updated) throw conflict('WORKSPACE_STATUS_CHANGED', 'Workspace status changed; refresh and retry');
        await recordAudit({
          actorUserId: req.user.id,
          action: `platform.tenant.${req.body.status === 'suspended' ? 'suspended' : 'reactivated'}`,
          entityType: 'tenant',
          entityId: String(updated._id),
          requestId: req.id,
          metadata: { status: updated.status },
        }, { session });
      });
      res.json({ data: publicTenant(updated, undefined) });
    } catch (error) { next(error); }
  });

  router.get('/users', validate({ query: listQuery }), async (req, res, next) => {
    try {
      const { q, page, limit } = req.query;
      const filter = q ? {
        $or: [
          { name: new RegExp(escapeRegex(q), 'i') },
          { email: new RegExp(escapeRegex(q), 'i') },
        ],
      } : {};
      const [users, total] = await Promise.all([
        User.find(filter).select('name email status lastLoginAt createdAt').sort({ createdAt: -1 })
          .skip((page - 1) * limit).limit(limit).lean(),
        User.countDocuments(filter),
      ]);
      const userIds = users.map((user) => user._id);
      const memberships = await Membership.aggregate([
        { $match: { userId: { $in: userIds }, status: 'active' } },
        { $group: { _id: '$userId', count: { $sum: 1 } } },
      ]);
      const workspaceCountByUser = new Map(memberships.map((entry) => [String(entry._id), entry.count]));
      res.json({
        data: users.map((user) => publicUser(user, workspaceCountByUser.get(String(user._id)) ?? 0, protectedEmails)),
        meta: { total, page, limit },
      });
    } catch (error) { next(error); }
  });

  router.get('/billing', validate({ query: billingQuery }), async (req, res, next) => {
    try {
      const { q, page, limit } = req.query;
      const tenantFilter = { status: { $ne: 'closed' } };
      if (q) tenantFilter.$or = [
        { name: new RegExp(escapeRegex(q), 'i') },
        { contactEmail: new RegExp(escapeRegex(q), 'i') },
      ];
      const [tenants, total, plans, metrics] = await Promise.all([
        Tenant.find(tenantFilter).select('name status').sort({ createdAt: -1 })
          .skip((page - 1) * limit).limit(limit).lean(),
        Tenant.countDocuments(tenantFilter),
        Plan.find({ productCode: quoteFlowProductCode }).sort({ code: 1, billingInterval: 1, version: -1 }).lean(),
        getBillingMetrics(),
      ]);
      const tenantIds = tenants.map((tenant) => tenant._id);
      const subscriptions = await Subscription.find({
        tenantId: { $in: tenantIds },
        productCode: quoteFlowProductCode,
        isCurrent: true,
      }).lean();
      const recentPayments = await PaymentTransaction.find({
        purpose: 'subscription',
        status: 'succeeded',
      }).sort({ paidAt: -1 }).limit(10).lean();
      const recentPlanRequestEvents = await AuditLog.find({ action: 'billing.plan.requested' })
        .sort({ occurredAt: -1 }).limit(10)
        .select('tenantId metadata occurredAt').lean();
      const relatedTenantIds = [...new Set([
        ...recentPayments.map((payment) => String(payment.tenantId)),
        ...recentPlanRequestEvents.map((event) => String(event.tenantId)),
      ])];
      const relatedTenants = await Tenant.find({ _id: { $in: relatedTenantIds } }).select('name').lean();
      const relatedTenantNames = new Map(relatedTenants.map((tenant) => [String(tenant._id), tenant.name]));
      const subscriptionByTenant = new Map(subscriptions.map((subscription) => [
        String(subscription.tenantId),
        subscription,
      ]));
      res.json({
        data: {
          billing: metrics,
          plans: plans.map(publicPlan),
          subscriptions: tenants.map((tenant) => {
            const subscription = subscriptionByTenant.get(String(tenant._id));
            return subscription
              ? publicSubscription(subscription, tenant)
              : { id: null, tenantId: String(tenant._id), tenantName: tenant.name, status: 'unassigned', accessAllowed: true };
          }),
          recentPayments: recentPayments.map((payment) => ({
            id: String(payment._id),
            tenantName: relatedTenantNames.get(String(payment.tenantId)) ?? 'Workspace',
            amountMinor: payment.amountMinor,
            currency: payment.currency,
            reference: payment.providerReference,
            paidAt: payment.paidAt,
          })),
          recentPlanRequests: recentPlanRequestEvents.map((event) => ({
            id: String(event._id),
            tenantName: relatedTenantNames.get(String(event.tenantId)) ?? 'Workspace',
            planCode: event.metadata?.planCode ?? 'unknown',
            planName: event.metadata?.planName ?? 'Plan request',
            priceMinor: event.metadata?.priceMinor ?? 0,
            currency: event.metadata?.currency ?? 'ZAR',
            requestedAt: event.occurredAt,
          })),
        },
        meta: { total, page, limit },
      });
    } catch (error) { next(error); }
  });

  router.post('/billing/plans/initialize', async (req, res, next) => {
    try {
      let plans;
      await mongoose.connection.transaction(async (session) => {
        plans = [await ensureTrialPlan(session)];
        for (const definition of draftQuoteFlowPlans) {
          const plan = await Plan.findOneAndUpdate(
            {
              productCode: definition.productCode,
              code: definition.code,
              billingInterval: definition.billingInterval,
              version: definition.version,
            },
            { $setOnInsert: definition },
            { new: true, upsert: true, session, setDefaultsOnInsert: true },
          );
          plans.push(plan);
        }
        await recordAudit({
          actorUserId: req.user.id,
          action: 'billing.plan.drafts_initialized',
          entityType: 'plan',
          requestId: req.id,
          metadata: { count: plans.length, published: false },
        }, { session });
      });
      res.status(201).json({ data: plans.map(publicPlan) });
    } catch (error) { next(error); }
  });

  router.post('/billing/tenants/:id/trial', validate({ params: idParams }), async (req, res, next) => {
    try {
      let subscription;
      await mongoose.connection.transaction(async (session) => {
        const tenant = await Tenant.findById(req.params.id).session(session).lean();
        if (!tenant || tenant.status === 'closed') throw notFound('Workspace not found');
        const existing = await Subscription.findOne({
          tenantId: tenant._id,
          productCode: quoteFlowProductCode,
          isCurrent: true,
        }).session(session);
        if (existing) throw conflict('SUBSCRIPTION_ALREADY_ASSIGNED', 'Workspace already has a current subscription');
        subscription = await createTrialSubscription({
          tenantId: tenant._id,
          actorUserId: req.user.id,
          session,
        });
        await recordAudit({
          tenantId: tenant._id,
          actorUserId: req.user.id,
          action: 'billing.subscription.trial_started',
          entityType: 'subscription',
          entityId: String(subscription._id),
          requestId: req.id,
          metadata: { productCode: quoteFlowProductCode, trialEndsAt: subscription.trialEndsAt },
        }, { session });
      });
      const tenant = await Tenant.findById(req.params.id).select('name').lean();
      res.status(201).json({ data: publicSubscription(subscription, tenant) });
    } catch (error) { next(error); }
  });

  router.patch('/billing/subscriptions/:id/status', validate({ params: idParams, body: subscriptionStatusBody }), async (req, res, next) => {
    try {
      let updated;
      await mongoose.connection.transaction(async (session) => {
        const current = await Subscription.findOne({
          _id: req.params.id,
          productCode: quoteFlowProductCode,
          isCurrent: true,
        }).session(session);
        if (!current) throw notFound('Subscription not found');
        if (req.body.status === 'past_due'
          && (current.status !== 'active' || current.planSnapshot.priceMinor < 1)) {
          throw conflict('SUBSCRIPTION_NOT_OVERDUE', 'Only an active paid subscription can be marked past due');
        }
        if (req.body.status === 'active' && current.planSnapshot.billingInterval === 'none') {
          throw conflict('PLAN_NOT_ACTIVATABLE', 'A trial cannot be manually converted to an active subscription');
        }
        if (req.body.status === 'active' && current.planSnapshot.priceMinor > 0) {
          throw conflict('PAYMENT_RECORD_REQUIRED', 'Record a manual payment before activating a paid subscription');
        }
        if (req.body.status === 'cancelled' && ['past_due', 'grace_period', 'suspended'].includes(current.status)) {
          throw conflict('SUBSCRIPTION_REQUIRES_RESOLUTION', 'Resolve the overdue or suspended status before cancelling');
        }
        current.status = req.body.status;
        current.updatedBy = req.user.id;
        if (req.body.status === 'past_due') current.graceEndsAt = addDays(new Date(), graceDurationDays);
        else if (req.body.status === 'active') {
          current.graceEndsAt = undefined;
          current.cancelAtPeriodEnd = false;
        }
        if (req.body.status === 'cancelled') {
          current.cancelledAt = new Date();
          current.cancelAtPeriodEnd = true;
        }
        else current.cancelledAt = undefined;
        updated = await current.save({ session });
        await recordAudit({
          tenantId: current.tenantId,
          actorUserId: req.user.id,
          action: `billing.subscription.${req.body.status}`,
          entityType: 'subscription',
          entityId: String(current._id),
          requestId: req.id,
          metadata: { status: req.body.status, graceEndsAt: current.graceEndsAt },
        }, { session });
      });
      const tenant = await Tenant.findById(updated.tenantId).select('name').lean();
      res.json({ data: publicSubscription(updated, tenant) });
    } catch (error) { next(error); }
  });

  router.post('/billing/subscriptions/:id/payments', validate({ params: idParams, body: subscriptionPaymentBody }), async (req, res, next) => {
    try {
      let payment;
      let subscription;
      let existingPaymentFound = false;
      await mongoose.connection.transaction(async (session) => {
        subscription = await Subscription.findOne({
          _id: req.params.id,
          productCode: quoteFlowProductCode,
          isCurrent: true,
        }).session(session);
        if (!subscription) throw notFound('Subscription not found');
        const existingPayment = await PaymentTransaction.findOne({
          tenantId: subscription.tenantId,
          idempotencyKey: req.body.idempotencyKey,
        }).session(session).lean();
        if (existingPayment) {
          if (String(existingPayment.subscriptionId) !== String(subscription._id)
            || existingPayment.amountMinor !== req.body.amountMinor
            || existingPayment.providerReference !== req.body.reference
            || String(existingPayment.metadata?.planId).toLowerCase() !== req.body.planId.toLowerCase()) {
            throw conflict('IDEMPOTENCY_KEY_REUSED', 'Idempotency key was already used for a different payment');
          }
          payment = existingPayment;
          existingPaymentFound = true;
          return;
        }

        const plan = await Plan.findOne({
          _id: req.body.planId,
          productCode: quoteFlowProductCode,
          status: { $in: ['draft', 'active'] },
        }).session(session).lean();
        if (!plan) throw notFound('Billing plan not found');
        if (plan.priceMinor < 1 || plan.billingInterval === 'none') {
          throw conflict('PLAN_NOT_BILLABLE', 'Choose a paid monthly or annual plan to record a subscription payment');
        }
        const now = new Date();
        const periodStart = subscription.currentPeriodEnd && subscription.currentPeriodEnd > now
          ? subscription.currentPeriodEnd : now;
        subscription.planId = plan._id;
        subscription.planSnapshot = planSnapshot(plan);
        subscription.status = 'active';
        subscription.provider = 'manual';
        subscription.currentPeriodStart = periodStart;
        subscription.currentPeriodEnd = addBillingPeriod(periodStart, plan.billingInterval);
        subscription.trialEndsAt = undefined;
        subscription.graceEndsAt = undefined;
        subscription.cancelledAt = undefined;
        subscription.cancelAtPeriodEnd = false;
        subscription.updatedBy = req.user.id;
        await subscription.save({ session });

        [payment] = await PaymentTransaction.create([{
          tenantId: subscription.tenantId,
          subscriptionId: subscription._id,
          purpose: 'subscription',
          provider: 'manual',
          providerReference: req.body.reference,
          amountMinor: req.body.amountMinor,
          currency: plan.currency,
          status: 'succeeded',
          idempotencyKey: req.body.idempotencyKey,
          paidAt: now,
          notes: req.body.notes,
          recordedBy: req.user.id,
          metadata: { planId: String(plan._id) },
        }], { session });
        await recordAudit({
          tenantId: subscription.tenantId,
          actorUserId: req.user.id,
          action: 'billing.payment.recorded',
          entityType: 'payment_transaction',
          entityId: String(payment._id),
          requestId: req.id,
          metadata: { subscriptionId: String(subscription._id), amountMinor: req.body.amountMinor, currency: plan.currency },
        }, { session });
      });
      res.status(existingPaymentFound ? 200 : 201)
        .json({ data: { id: String(payment._id), status: payment.status } });
    } catch (error) {
      if (error?.code === 11000 && subscription) {
        const existingPayment = await PaymentTransaction.findOne({
          tenantId: subscription.tenantId,
          idempotencyKey: req.body.idempotencyKey,
        }).lean();
        if (existingPayment
          && String(existingPayment.subscriptionId) === String(subscription._id)
          && existingPayment.amountMinor === req.body.amountMinor
          && existingPayment.providerReference === req.body.reference
          && String(existingPayment.metadata?.planId).toLowerCase() === req.body.planId.toLowerCase()) {
          return res.status(200).json({ data: { id: String(existingPayment._id), status: existingPayment.status } });
        }
        if (error.keyPattern?.providerReference) {
          return next(conflict('PAYMENT_REFERENCE_ALREADY_RECORDED', 'This payment reference has already been recorded'));
        }
      }
      next(error);
    }
  });

  router.patch('/users/:id/status', validate({ params: idParams, body: userStatusBody }), async (req, res, next) => {
    try {
      const current = await User.findById(req.params.id).lean();
      if (!current) throw notFound('User not found');
      if (req.body.status === 'disabled'
        && (String(current._id) === req.user.id || protectedEmails.has(current.email.toLowerCase()))) {
        throw forbidden('PLATFORM_ADMIN_PROTECTED', 'Configured platform admin accounts cannot be disabled here');
      }
      if (current.status === req.body.status) {
        return res.json({ data: publicUser(current, undefined, protectedEmails) });
      }
      const now = new Date();
      let updated;
      await mongoose.connection.transaction(async (session) => {
        updated = await User.findOneAndUpdate(
          { _id: current._id, status: current.status },
          { $set: { status: req.body.status } },
          { new: true, runValidators: true, session },
        );
        if (!updated) throw conflict('USER_STATUS_CHANGED', 'User status changed; refresh and retry');
        if (req.body.status === 'disabled') {
          await Session.updateMany(
            { userId: current._id, revokedAt: null },
            { $set: { revokedAt: now } },
            { session },
          );
        }
        await recordAudit({
          actorUserId: req.user.id,
          action: `platform.user.${req.body.status}`,
          entityType: 'user',
          entityId: String(updated._id),
          requestId: req.id,
          metadata: { status: updated.status },
        }, { session });
      });
      res.json({ data: publicUser(updated, undefined, protectedEmails) });
    } catch (error) { next(error); }
  });

  return router;
}
