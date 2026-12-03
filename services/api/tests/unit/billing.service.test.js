import { describe, expect, it } from 'vitest';
import { getSubscriptionAccess } from '../../src/modules/billing/billing.service.js';

describe('getSubscriptionAccess', () => {
  const trialEndsAt = new Date('2027-01-15T00:00:00.000Z');
  const graceEndsAt = new Date('2027-01-22T00:00:00.000Z');

  it('allows unassigned workspaces and trials that have not ended', () => {
    expect(getSubscriptionAccess(null)).toEqual({ status: 'unassigned', accessAllowed: true });
    expect(getSubscriptionAccess({
      status: 'trialing',
      trialEndsAt,
      graceEndsAt,
    }, new Date('2027-01-14T23:59:59.999Z'))).toMatchObject({
      status: 'trialing',
      accessAllowed: true,
    });
  });

  it('allows access only through the grace window after a trial ends', () => {
    expect(getSubscriptionAccess({
      status: 'trialing',
      trialEndsAt,
      graceEndsAt,
    }, trialEndsAt)).toMatchObject({
      status: 'past_due',
      accessAllowed: true,
      graceEndsAt,
    });
    expect(getSubscriptionAccess({
      status: 'trialing',
      trialEndsAt,
      graceEndsAt,
    }, graceEndsAt)).toMatchObject({
      status: 'suspended',
      accessAllowed: false,
      graceEndsAt,
    });
  });

  it('pauses access for manually overdue subscriptions after their grace period', () => {
    expect(getSubscriptionAccess({
      status: 'past_due',
      graceEndsAt,
    }, new Date('2027-01-21T23:59:59.999Z'))).toMatchObject({
      status: 'past_due',
      accessAllowed: true,
    });
    expect(getSubscriptionAccess({
      status: 'past_due',
      graceEndsAt,
    }, graceEndsAt)).toMatchObject({
      status: 'suspended',
      accessAllowed: false,
    });
  });
});
