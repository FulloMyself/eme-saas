import mongoose from 'mongoose';

const auditSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, default: null },
    actorUserId: { type: mongoose.Schema.Types.ObjectId, default: null },
    action: { type: String, required: true, maxlength: 80 },
    entityType: { type: String, maxlength: 60 },
    entityId: { type: String, maxlength: 60 },
    requestId: { type: String, maxlength: 60 },
    // Keep metadata small and free of secrets/personal data.
    metadata: { type: mongoose.Schema.Types.Mixed },
    occurredAt: { type: Date, default: Date.now },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
auditSchema.index({ tenantId: 1, occurredAt: -1 });
auditSchema.index({ occurredAt: -1 });

export const AuditLog = mongoose.models.AuditLog ?? mongoose.model('AuditLog', auditSchema);
