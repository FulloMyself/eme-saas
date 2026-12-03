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

const customerSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    customerType: { type: String, enum: ['individual', 'business'], required: true },
    displayName: { type: String, required: true, trim: true, maxlength: 160 },
    legalName: { type: String, trim: true, maxlength: 160 },
    email: { type: String, lowercase: true, trim: true, maxlength: 254 },
    phone: { type: String, trim: true, maxlength: 40 },
    billingAddress: { type: addressSchema, default: undefined },
    deliveryAddress: { type: addressSchema, default: undefined },
    registrationNumber: { type: String, trim: true, maxlength: 60 },
    vatNumber: { type: String, trim: true, maxlength: 20 },
    notes: { type: String, trim: true, maxlength: 2000 },
    status: { type: String, enum: ['active', 'archived'], default: 'active' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'User' },
  },
  { timestamps: true },
);

customerSchema.index({ tenantId: 1, status: 1, displayName: 1 });
customerSchema.index({ tenantId: 1, email: 1 });

export const Customer = mongoose.models.Customer ?? mongoose.model('Customer', customerSchema);
