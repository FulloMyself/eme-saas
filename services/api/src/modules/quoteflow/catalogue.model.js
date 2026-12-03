import mongoose from 'mongoose';

const catalogueSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    itemType: { type: String, enum: ['product', 'service'], required: true },
    code: { type: String, trim: true, uppercase: true, maxlength: 60 },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, trim: true, maxlength: 2000 },
    unit: { type: String, trim: true, maxlength: 30 },
    unitPriceMinor: { type: Number, required: true, min: 0, max: 9007199254740991 },
    currency: { type: String, trim: true, uppercase: true, required: true, minlength: 3, maxlength: 3 },
    taxCode: { type: String, trim: true, maxlength: 30 },
    taxRateBps: { type: Number, min: 0, max: 100000 },
    status: { type: String, enum: ['active', 'archived'], default: 'active' },
  },
  { timestamps: true },
);

catalogueSchema.index({ tenantId: 1, status: 1, name: 1 });
catalogueSchema.index(
  { tenantId: 1, code: 1 },
  { unique: true, partialFilterExpression: { code: { $type: 'string' } } },
);

export const CatalogueItem = mongoose.models.CatalogueItem ?? mongoose.model('CatalogueItem', catalogueSchema);
