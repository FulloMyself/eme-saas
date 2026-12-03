import { Plan } from './plan.model.js';
import { Subscription } from './subscription.model.js';
import {
  addDays,
  graceDurationDays,
  quoteFlowProductCode,
  trialDurationDays,
} from './billing.constants.js';

function snapshotPlan(plan) {
  return {
    code: plan.code,
    name: plan.name,
    billingInterval: plan.billingInterval,
    priceMinor: plan.priceMinor,
    currency: plan.currency,
    entitlements: plan.entitlements ?? {},
  };
}

export async function ensureTrialPlan(session) {
  return Plan.findOneAndUpdate(
    { productCode: quoteFlowProductCode, code: 'trial', billingInterval: 'none', version: 1 },
    {
      $setOnInsert: {
        productCode: quoteFlowProductCode,
        code: 'trial',
        name: 'QuoteFlow Pilot Trial',
        billingInterval: 'none',
        priceMinor: 0,
        currency: 'ZAR',
        entitlements: {},
        status: 'active',
        isPublic: false,
        version: 1,
      },
    },
    { new: true, upsert: true, setDefaultsOnInsert: true, session },
  );
}

export async function createTrialSubscription({ tenantId, actorUserId, session, startsAt = new Date() }) {
  const plan = await ensureTrialPlan(session);
  const trialEndsAt = addDays(startsAt, trialDurationDays);
  const [subscription] = await Subscription.create([{
    tenantId,
    productCode: quoteFlowProductCode,
    planId: plan._id,
    planSnapshot: snapshotPlan(plan),
    status: 'trialing',
    provider: null,
    currentPeriodStart: startsAt,
    currentPeriodEnd: trialEndsAt,
    trialStartsAt: startsAt,
    trialEndsAt,
    graceEndsAt: addDays(trialEndsAt, graceDurationDays),
    isCurrent: true,
    createdBy: actorUserId,
  }], { session });
  return subscription;
}

export function getSubscriptionAccess(subscription, now = new Date()) {
  if (!subscription) {
    return { status: 'unassigned', accessAllowed: true };
  }

  if (subscription.status === 'trialing' && subscription.trialEndsAt) {
    if (new Date(subscription.trialEndsAt) > now) {
      return { status: 'trialing', accessAllowed: true };
    }
    const graceEndsAt = subscription.graceEndsAt
      ?? addDays(new Date(subscription.trialEndsAt), graceDurationDays);
    return {
      status: now < graceEndsAt ? 'past_due' : 'suspended',
      accessAllowed: now < graceEndsAt,
      graceEndsAt,
    };
  }

  if (subscription.status === 'past_due' || subscription.status === 'grace_period') {
    const graceEndsAt = subscription.graceEndsAt ? new Date(subscription.graceEndsAt) : null;
    const accessAllowed = Boolean(graceEndsAt && now < graceEndsAt);
    return {
      status: accessAllowed ? subscription.status : 'suspended',
      accessAllowed,
      graceEndsAt,
    };
  }

  if (subscription.status === 'cancelled' && subscription.currentPeriodEnd) {
    const accessAllowed = now < new Date(subscription.currentPeriodEnd);
    return { status: accessAllowed ? 'active' : 'expired', accessAllowed };
  }

  return {
    status: subscription.status,
    accessAllowed: subscription.status === 'active',
    graceEndsAt: subscription.graceEndsAt,
  };
}

export function planSnapshot(plan) {
  return snapshotPlan(plan);
}
