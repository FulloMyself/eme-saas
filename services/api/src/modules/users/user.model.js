import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    emailVerifiedAt: { type: Date, default: null },
    passwordHash: { type: String, required: true, select: false },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    phone: { type: String, trim: true, maxlength: 40 },
    personalIdNumberEncrypted: { type: String, select: false },
    pendingEmail: { type: String, lowercase: true, trim: true, maxlength: 254 },
    emailChangeTokenHash: { type: String, select: false },
    emailChangeExpiresAt: { type: Date },
    status: { type: String, enum: ['active', 'disabled'], default: 'active' },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true },
);
userSchema.index({ emailChangeTokenHash: 1 }, { unique: true, sparse: true });

export const User = mongoose.models.User ?? mongoose.model('User', userSchema);
