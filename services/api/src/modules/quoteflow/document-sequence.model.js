import mongoose from 'mongoose';

const sequenceSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true },
    documentType: { type: String, enum: ['quotation', 'invoice'], required: true },
    prefix: { type: String, required: true, maxlength: 20 },
    nextNumber: { type: Number, required: true, min: 1 },
    padding: { type: Number, required: true, min: 1, max: 10 },
  },
  { timestamps: true },
);

sequenceSchema.index({ tenantId: 1, documentType: 1 }, { unique: true });

export const DocumentSequence = mongoose.models.DocumentSequence ?? mongoose.model('DocumentSequence', sequenceSchema);
