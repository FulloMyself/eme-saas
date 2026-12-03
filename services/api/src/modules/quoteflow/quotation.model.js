import mongoose from 'mongoose';

const snapshotSchema = new mongoose.Schema({
  displayName: { type: String, trim: true, maxlength: 160 },
  legalName: { type: String, trim: true, maxlength: 160 },
  email: { type: String, trim: true, maxlength: 254 },
  phone: { type: String, trim: true, maxlength: 40 },
  billingAddress: { type: mongoose.Schema.Types.Mixed },
}, { _id: false });

const quotationSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'Customer' },
    quotationNumber: { type: String, required: true, trim: true, maxlength: 60 },
    sequenceNumber: { type: Number, required: true, min: 1 },
    status: { type: String, enum: ['draft', 'sent', 'accepted', 'declined', 'expired', 'cancelled'], default: 'draft' },
    issueDate: { type: Date, required: true },
    validUntil: { type: Date },
    currency: { type: String, required: true, uppercase: true, minlength: 3, maxlength: 3 },
    subtotalMinor: { type: Number, required: true, min: 0 },
    discountMinor: { type: Number, required: true, min: 0 },
    documentDiscountMinor: { type: Number, min: 0 },
    taxTotalMinor: { type: Number, required: true, min: 0 },
    totalMinor: { type: Number, required: true, min: 0 },
    customerSnapshot: { type: snapshotSchema, required: true },
    businessSnapshot: { type: mongoose.Schema.Types.Mixed, required: true },
    notes: { type: String, trim: true, maxlength: 4000 },
    terms: { type: String, trim: true, maxlength: 4000 },
    sentAt: { type: Date },
    acceptedAt: { type: Date },
    declinedAt: { type: Date },
    createdBy: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'User' },
  },
  { timestamps: true },
);

quotationSchema.index({ tenantId: 1, quotationNumber: 1 }, { unique: true });
quotationSchema.index({ tenantId: 1, status: 1, issueDate: -1 });
quotationSchema.index({ tenantId: 1, customerId: 1, issueDate: -1 });

export const Quotation = mongoose.models.Quotation ?? mongoose.model('Quotation', quotationSchema);
