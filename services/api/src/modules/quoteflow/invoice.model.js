import mongoose from 'mongoose';

const invoiceSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'Customer' },
    quotationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Quotation' },
    invoiceNumber: { type: String, required: true, trim: true, maxlength: 60 },
    sequenceNumber: { type: Number, required: true, min: 1 },
    status: { type: String, enum: ['issued', 'partially_paid', 'paid', 'overdue', 'void'], default: 'issued' },
    issueDate: { type: Date, required: true },
    dueDate: { type: Date },
    currency: { type: String, required: true, uppercase: true, minlength: 3, maxlength: 3 },
    subtotalMinor: { type: Number, required: true, min: 0 },
    discountMinor: { type: Number, required: true, min: 0 },
    taxTotalMinor: { type: Number, required: true, min: 0 },
    totalMinor: { type: Number, required: true, min: 0 },
    amountPaidMinor: { type: Number, required: true, min: 0, default: 0 },
    balanceDueMinor: { type: Number, required: true, min: 0 },
    customerSnapshot: { type: mongoose.Schema.Types.Mixed, required: true },
    businessSnapshot: { type: mongoose.Schema.Types.Mixed, required: true },
    notes: { type: String, trim: true, maxlength: 4000 },
    terms: { type: String, trim: true, maxlength: 4000 },
    issuedAt: { type: Date, required: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'User' },
  },
  { timestamps: true },
);

invoiceSchema.index({ tenantId: 1, invoiceNumber: 1 }, { unique: true });
invoiceSchema.index({ tenantId: 1, status: 1, issueDate: -1 });
invoiceSchema.index({ tenantId: 1, customerId: 1, issueDate: -1 });
invoiceSchema.index({ tenantId: 1, dueDate: 1, status: 1 });
invoiceSchema.index(
  { tenantId: 1, quotationId: 1 },
  { unique: true, partialFilterExpression: { quotationId: { $type: 'objectId' } } },
);

export const Invoice = mongoose.models.Invoice ?? mongoose.model('Invoice', invoiceSchema);
