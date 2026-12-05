import { prisma } from '../db/prisma.js';

export async function logAudit({
  actorId = null,
  action,
  targetType = null,
  targetId = null,
  metadata = {},
}) {
  try {
    await prisma.audit_log.create({
      data: {
        actor_id: actorId,
        action,
        target_type: targetType,
        target_id: targetId,
        metadata,
      },
    });
  } catch (err) {
    // Never break the main request if audit logging fails.
    console.error('Audit log write failed:', err.message);
  }
}
