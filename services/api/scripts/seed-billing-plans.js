import mongoose from 'mongoose';
import { loadEnv } from '../src/config/env.js';
import { recordAudit } from '../src/modules/audit/audit.service.js';
import { draftQuoteFlowPlans } from '../src/modules/billing/billing.constants.js';
import { Plan } from '../src/modules/billing/plan.model.js';
import { ensureTrialPlan } from '../src/modules/billing/billing.service.js';

function getConfirmedMissingCount(args) {
  const flag = args.find((argument) => argument.startsWith('--confirm-missing='));
  if (!flag) return null;
  const value = Number(flag.slice('--confirm-missing='.length));
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

async function seedBillingPlans() {
  const args = process.argv.slice(2);
  const apply = args.includes('--apply');
  const allowedArgs = args.filter((argument) => argument === '--apply' || argument.startsWith('--confirm-missing='));
  if (allowedArgs.length !== args.length) throw new Error('Supported arguments: --apply --confirm-missing=<count>');
  const env = loadEnv();
  await mongoose.connect(env.MONGODB_URI);
  try {
    const definitions = [{
      productCode: 'quoteflow',
      code: 'trial',
      billingInterval: 'none',
      version: 1,
    }, ...draftQuoteFlowPlans.map(({ productCode, code, billingInterval, version }) => ({
      productCode, code, billingInterval, version,
    }))];
    const existing = await Plan.find({
      $or: definitions,
    }).select('productCode code billingInterval version').lean();
    const existingKeys = new Set(existing.map((plan) =>
      `${plan.productCode}:${plan.code}:${plan.billingInterval}:${plan.version}`));
    const missing = definitions.filter((plan) =>
      !existingKeys.has(`${plan.productCode}:${plan.code}:${plan.billingInterval}:${plan.version}`));

    console.log(`Billing plan catalog: ${existing.length} present, ${missing.length} missing.`);
    console.log(`Missing plans: ${missing.map((plan) => plan.code).join(', ') || 'none'}`);
    if (!apply) {
      console.log('Dry run only. No database changes were made.');
      console.log(`To apply this exact count, rerun with --apply --confirm-missing=${missing.length}.`);
      return;
    }

    const confirmedCount = getConfirmedMissingCount(args);
    if (confirmedCount === null || confirmedCount !== missing.length) {
      throw new Error(`Confirmation mismatch. Expected --confirm-missing=${missing.length}; no changes were made.`);
    }
    if (missing.length === 0) return;

    await mongoose.connection.transaction(async (session) => {
      await ensureTrialPlan(session);
      for (const plan of draftQuoteFlowPlans) {
        await Plan.findOneAndUpdate(
          {
            productCode: plan.productCode,
            code: plan.code,
            billingInterval: plan.billingInterval,
            version: plan.version,
          },
          { $setOnInsert: plan },
          { upsert: true, new: true, setDefaultsOnInsert: true, session },
        );
      }
      await recordAudit({
        action: 'billing.plan.drafts_initialized',
        entityType: 'plan',
        metadata: { missingPlanCount: missing.length, published: false, source: 'seed-script' },
      }, { session });
    });
    console.log(`Initialized ${missing.length} missing draft plan(s). No plan was published.`);
  } finally {
    await mongoose.disconnect();
  }
}

seedBillingPlans().catch((error) => {
  console.error(`Billing plan seed failed: ${error.message}`);
  process.exitCode = 1;
});
