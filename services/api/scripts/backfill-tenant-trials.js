import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import { loadEnv } from '../src/config/env.js';
import { recordAudit } from '../src/modules/audit/audit.service.js';
import { quoteFlowProductCode } from '../src/modules/billing/billing.constants.js';
import { createTrialSubscription } from '../src/modules/billing/billing.service.js';
import { Subscription } from '../src/modules/billing/subscription.model.js';
import { Tenant } from '../src/modules/tenants/tenant.model.js';

const batchSize = 50;

function readOption(args, name) {
  const option = args.find((argument) => argument.startsWith(`${name}=`));
  return option ? option.slice(name.length + 1) : null;
}

function fingerprint(tenantIds) {
  return createHash('sha256').update(tenantIds.join(',')).digest('hex').slice(0, 16);
}

async function listEligibleTenantIds() {
  const tenants = await Tenant.find({ status: { $ne: 'closed' } }).select('_id').sort({ _id: 1 }).lean();
  if (tenants.length === 0) return [];
  const assignedIds = await Subscription.distinct('tenantId', {
    tenantId: { $in: tenants.map((tenant) => tenant._id) },
    productCode: quoteFlowProductCode,
    isCurrent: true,
  });
  const assigned = new Set(assignedIds.map(String));
  return tenants.map((tenant) => String(tenant._id)).filter((id) => !assigned.has(id));
}

async function backfillTenantTrials() {
  const args = process.argv.slice(2);
  const apply = args.includes('--apply');
  const allowedArgs = args.filter((argument) =>
    argument === '--apply' || argument.startsWith('--confirm-count=') || argument.startsWith('--confirm-hash='));
  if (allowedArgs.length !== args.length) {
    throw new Error('Supported arguments: --apply --confirm-count=<count> --confirm-hash=<fingerprint>');
  }
  const env = loadEnv();
  await mongoose.connect(env.MONGODB_URI);
  try {
    const tenantIds = await listEligibleTenantIds();
    const hash = fingerprint(tenantIds);
    console.log(`Eligible existing workspaces without a current QuoteFlow subscription: ${tenantIds.length}.`);
    console.log(`Target-set fingerprint: ${hash}`);
    if (!apply) {
      console.log('Dry run only. No database changes were made.');
      console.log(`To apply, rerun with --apply --confirm-count=${tenantIds.length} --confirm-hash=${hash}.`);
      return;
    }

    if (readOption(args, '--confirm-count') !== String(tenantIds.length)
      || readOption(args, '--confirm-hash') !== hash) {
      throw new Error('Confirmation mismatch. No workspace subscriptions were changed.');
    }

    let createdCount = 0;
    for (let offset = 0; offset < tenantIds.length; offset += batchSize) {
      const batch = tenantIds.slice(offset, offset + batchSize);
      const batchCreatedCount = await mongoose.connection.transaction(async (session) => {
        let createdInBatch = 0;
        const assignedIds = new Set((await Subscription.distinct('tenantId', {
          tenantId: { $in: batch },
          productCode: quoteFlowProductCode,
          isCurrent: true,
        }).session(session)).map(String));
        for (const tenantId of batch) {
          if (assignedIds.has(tenantId)) continue;
          const subscription = await createTrialSubscription({
            tenantId,
            session,
          });
          await recordAudit({
            tenantId,
            action: 'billing.subscription.trial_started',
            entityType: 'subscription',
            entityId: String(subscription._id),
            metadata: { source: 'existing-tenant-rollout' },
          }, { session });
          createdInBatch += 1;
        }
        return createdInBatch;
      });
      createdCount += batchCreatedCount;
    }
    console.log(`Created ${createdCount} trial subscription(s). Existing subscriptions were left unchanged.`);
  } finally {
    await mongoose.disconnect();
  }
}

backfillTenantTrials().catch((error) => {
  console.error(`Tenant trial backfill failed: ${error.message}`);
  process.exitCode = 1;
});
