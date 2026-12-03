import mongoose from 'mongoose';

const quotationItemSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    quotationId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true, ref: 'Quotation' },
    position: { type: Number, required: true, min: 1 },
    catalogueItemId: { type: mongoose.Schema.Types.ObjectId, ref: 'CatalogueItem', default: null },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    quantity: { type: Number, required: true, min: 0.0001, max: 1000000000 },
    unit: { type: String, trim: true, maxlength: 30 },
    unitPriceMinor: { type: Number, required: true, min: 0 },
    discountMinor: { type: Number, required: true, min: 0 },
    taxCode: { type: String, trim: true, maxlength: 30 },
    taxRateBps: { type: Number, min: 0, max: 100000 },
    taxAmountMinor: { type: Number, required: true, min: 0 },
    lineTotalMinor: { type: Number, required: true, min: 0 },
  },
  { timestamps: true },
);

quotationItemSchema.index({ tenantId: 1, quotationId: 1, position: 1 });
quotationItemSchema.index({ tenantId: 1, catalogueItemId: 1 });

export const QuotationItem = mongoose.models.QuotationItem ?? mongoose.model('QuotationItem', quotationItemSchema);
