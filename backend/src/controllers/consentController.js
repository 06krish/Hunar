import { ALLOWED_CONSENT_TYPES, CONSENT_MANAGER_ROLES } from '../constants/consents.js';
import { listUserConsents, recordConsent } from '../services/consentService.js';

export async function createConsent(req, res) {
  const { consent_type: consentType, granted, user_id: requestedUserId } = req.body ?? {};

  if (!ALLOWED_CONSENT_TYPES.includes(consentType)) {
    return res.status(400).json({
      error: `Invalid consent_type. Allowed: ${ALLOWED_CONSENT_TYPES.join(', ')}`,
    });
  }

  if (typeof granted !== 'boolean') {
    return res.status(400).json({ error: '`granted` must be a boolean' });
  }

  const canActForOthers = CONSENT_MANAGER_ROLES.includes(req.user.role);
  if (requestedUserId && requestedUserId !== req.user.id && !canActForOthers) {
    return res.status(403).json({ error: 'Forbidden: cannot record consent for another user' });
  }

  const targetUserId = requestedUserId && canActForOthers ? requestedUserId : req.user.id;

  try {
    const consent = await recordConsent({
      actorId: req.user.id,
      targetUserId,
      consentType,
      granted,
    });
    return res.status(201).json({ consent });
  } catch (err) {
    console.error('Consent creation failed:', err);
    return res.status(500).json({ error: 'Unable to record consent' });
  }
}

export async function getMyConsents(req, res) {
  try {
    const consents = await listUserConsents(req.user.id);
    return res.json({ consents });
  } catch (err) {
    console.error('Consent lookup failed:', err);
    return res.status(500).json({ error: 'Unable to retrieve consents' });
  }
}
