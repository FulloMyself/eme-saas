import mongoose from 'mongoose';
import { ROLES } from '../permissions/roles.js';

const membershipSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: ROLES, required: true },
    status: { type: String, enum: ['active', 'invited', 'suspended'], default: 'active' },
  },
  { timestamps: true },
);
membershipSchema.index({ tenantId: 1, userId: 1 }, { unique: true });
membershipSchema.index({ userId: 1, status: 1 });

export const Membership = mongoose.models.Membership ?? mongoose.model('Membership', membershipSchema);
