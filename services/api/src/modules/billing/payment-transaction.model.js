import mongoose from 'mongoose';

const paymentTransactionSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'Tenant' },
    subscriptionId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'Subscription' },
    purpose: { type: String, enum: ['subscription'], required: true },
    provider: { type: String, enum: ['manual', 'payfast', 'paystack'], required: true },
    providerReference: { type: String, trim: true, maxlength: 160 },
    amountMinor: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    currency: { type: String, required: true, uppercase: true, minlength: 3, maxlength: 3 },
    status: { type: String, enum: ['created', 'pending', 'succeeded', 'failed', 'refunded', 'reversed'], required: true },
    idempotencyKey: { type: String, maxlength: 160 },
    paidAt: { type: Date, default: null },
    failureCode: { type: String, maxlength: 80 },
    notes: { type: String, trim: true, maxlength: 1000 },
    recordedBy: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'User' },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true },
);

paymentTransactionSchema.index({ tenantId: 1, createdAt: -1 });
paymentTransactionSchema.index({ tenantId: 1, subscriptionId: 1, createdAt: -1 });
paymentTransactionSchema.index(
  { provider: 1, providerReference: 1 },
  { unique: true, partialFilterExpression: { providerReference: { $type: 'string' } } },
);
paymentTransactionSchema.index(
  { tenantId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } },
);

export const PaymentTransaction = mongoose.models.PaymentTransaction
  ?? mongoose.model('PaymentTransaction', paymentTransactionSchema);
