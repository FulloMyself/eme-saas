import mongoose from 'mongoose';

const addressSchema = new mongoose.Schema(
  {
    line1: { type: String, trim: true, maxlength: 160 },
    line2: { type: String, trim: true, maxlength: 160 },
    city: { type: String, trim: true, maxlength: 100 },
    province: { type: String, trim: true, maxlength: 100 },
    postalCode: { type: String, trim: true, maxlength: 20 },
    country: { type: String, trim: true, maxlength: 100 },
  },
  { _id: false },
);

const tenantSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 160 },
    country: { type: String, default: 'ZA' },
    currency: { type: String, default: 'ZAR' },
    timezone: { type: String, default: 'Africa/Johannesburg' },
    contactEmail: { type: String, lowercase: true, trim: true, maxlength: 254 },
    contactPhone: { type: String, trim: true, maxlength: 40 },
    vatNumber: { type: String, trim: true, maxlength: 20 },
    registrationNumber: { type: String, trim: true, uppercase: true, maxlength: 20 },
    businessAddress: { type: addressSchema, default: undefined },
    status: { type: String, enum: ['active', 'suspended', 'closed'], default: 'active' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

export const Tenant = mongoose.models.Tenant ?? mongoose.model('Tenant', tenantSchema);
