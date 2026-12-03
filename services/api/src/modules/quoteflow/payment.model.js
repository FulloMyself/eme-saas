import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    invoiceId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true, ref: 'Invoice' },
    customerId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'Customer' },
    amountMinor: { type: Number, required: true, min: 1 },
    currency: { type: String, required: true, uppercase: true, minlength: 3, maxlength: 3 },
    paymentDate: { type: Date, required: true },
    method: { type: String, enum: ['cash', 'eft', 'card', 'other'], required: true },
    reference: { type: String, trim: true, maxlength: 120 },
    status: { type: String, enum: ['recorded', 'reversed'], default: 'recorded' },
    notes: { type: String, trim: true, maxlength: 1000 },
    recordedBy: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'User' },
    reversalOfPaymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment' },
  },
  { timestamps: true },
);

paymentSchema.index({ tenantId: 1, invoiceId: 1, paymentDate: -1 });
paymentSchema.index({ tenantId: 1, customerId: 1, paymentDate: -1 });

export const Payment = mongoose.models.Payment ?? mongoose.model('Payment', paymentSchema);
