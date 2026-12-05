import { prisma } from '../db/prisma.js';
import { logAudit } from '../utils/audit.js';

export async function recordConsent({ actorId, targetUserId, consentType, granted }) {
  const consent = await prisma.consents.create({
    data: {
      user_id: targetUserId,
      granted_by_id: actorId,
      consent_type: consentType,
      granted,
    },
  });

  await logAudit({
    actorId,
    action: granted ? 'CONSENT_GRANTED' : 'CONSENT_REVOKED',
    targetType: 'consent',
    targetId: consent.id,
    metadata: { consent_type: consentType, target_user_id: targetUserId },
  });

  return consent;
}

export function listUserConsents(userId) {
  return prisma.consents.findMany({
    where: { user_id: userId },
    orderBy: { granted_at: 'desc' },
  });
}
