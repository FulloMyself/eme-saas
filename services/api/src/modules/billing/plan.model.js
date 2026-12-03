import mongoose from 'mongoose';

const planSchema = new mongoose.Schema(
  {
    productCode: { type: String, required: true, lowercase: true, trim: true, maxlength: 40 },
    code: { type: String, required: true, lowercase: true, trim: true, maxlength: 40 },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    billingInterval: { type: String, enum: ['month', 'year', 'none'], required: true },
    priceMinor: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
    currency: { type: String, required: true, uppercase: true, minlength: 3, maxlength: 3 },
    entitlements: { type: mongoose.Schema.Types.Mixed, default: {} },
    status: { type: String, enum: ['draft', 'active', 'retired'], default: 'draft' },
    isPublic: { type: Boolean, default: false },
    version: { type: Number, required: true, min: 1, default: 1 },
  },
  { timestamps: true },
);

planSchema.index(
  { productCode: 1, code: 1, billingInterval: 1, version: 1 },
  { unique: true },
);
planSchema.index({ productCode: 1, isPublic: 1, status: 1 });

export const Plan = mongoose.models.Plan ?? mongoose.model('Plan', planSchema);
