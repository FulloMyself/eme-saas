import { AuditLog } from './audit.model.js';

/** Append-only. Pass { session } to include the write in a transaction. */
export async function recordAudit(event, { session } = {}) {
  await AuditLog.create([{ ...event, occurredAt: new Date() }], { session });
}
