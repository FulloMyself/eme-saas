import mongoose from 'mongoose';

const planSnapshotSchema = new mongoose.Schema({
  code: { type: String, required: true },
  name: { type: String, required: true },
  billingInterval: { type: String, enum: ['month', 'year', 'none'], required: true },
  priceMinor: { type: Number, required: true, min: 0 },
  currency: { type: String, required: true, uppercase: true, minlength: 3, maxlength: 3 },
  entitlements: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { _id: false });

const subscriptionSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'Tenant' },
    productCode: { type: String, required: true, lowercase: true, trim: true, maxlength: 40 },
    planId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'Plan' },
    planSnapshot: { type: planSnapshotSchema, required: true },
    status: {
      type: String,
      enum: ['pending', 'trialing', 'active', 'past_due', 'grace_period', 'suspended', 'cancelled', 'expired'],
      required: true,
    },
    provider: { type: String, enum: ['manual', 'payfast', 'paystack', null], default: null },
    providerCustomerRef: { type: String, maxlength: 160 },
    providerSubscriptionRef: { type: String, maxlength: 160 },
    currentPeriodStart: { type: Date },
    currentPeriodEnd: { type: Date },
    trialStartsAt: { type: Date },
    trialEndsAt: { type: Date },
    cancelAtPeriodEnd: { type: Boolean, default: false },
    cancelledAt: { type: Date },
    graceEndsAt: { type: Date },
    isCurrent: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

subscriptionSchema.index(
  { tenantId: 1, productCode: 1 },
  { unique: true, partialFilterExpression: { isCurrent: true } },
);
subscriptionSchema.index({ tenantId: 1, productCode: 1, status: 1 });
subscriptionSchema.index({ provider: 1, providerSubscriptionRef: 1 }, { sparse: true });
subscriptionSchema.index({ status: 1, currentPeriodEnd: 1 });

export const Subscription = mongoose.models.Subscription
  ?? mongoose.model('Subscription', subscriptionSchema);
