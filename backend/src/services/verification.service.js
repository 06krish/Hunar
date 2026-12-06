import crypto from 'node:crypto';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { prisma } from '../db/prisma.js';
import { AppError } from '../utils/appError.js';
import { logAudit } from '../utils/audit.js';
import { generateVerificationSignals } from './verificationSignalsMock.js';

const PRIVATE_BUCKET = process.env.SUPABASE_VERIFICATION_BUCKET || 'verification-private';

function getStorage() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new AppError('Private evidence storage is not configured', 500);
  return createClient(url, key, { auth: { persistSession: false } });
}

async function getOwnedArtisanProfile(user) {
  if (user.role === 'artisan') {
    const profile = await prisma.artisan_profiles.findUnique({
      where: { user_id: user.id },
      include: { artisan_groups: { select: { coordinator_id: true } } },
    });
    return profile;
  }
  return null;
}

async function verifyCoordinatorCanManage(userId, artisanId) {
  const profile = await prisma.artisan_profiles.findUnique({
    where: { id: artisanId },
    select: { id: true, group_id: true, artisan_groups: { select: { coordinator_id: true } } },
  });
  if (!profile) throw new AppError('Artisan profile not found', 404);
  if (profile.artisan_groups?.coordinator_id !== userId) {
    throw new AppError('Forbidden: artisan is outside your coordinator group', 403);
  }
  return profile;
}

async function resolveCaseTarget(user, artisanId, productId) {
  let artisan;
  if (user.role === 'artisan') {
    artisan = await getOwnedArtisanProfile(user);
    if (!artisan) throw new AppError('Artisan profile not found', 404);
    if (artisanId && artisanId !== artisan.id) {
      throw new AppError('Forbidden: you cannot submit a case for another artisan', 403);
    }
  } else if (user.role === 'coordinator') {
    if (!artisanId) throw new AppError('artisan_id is required for coordinator submissions', 400);
    artisan = await verifyCoordinatorCanManage(user.id, artisanId);
  } else {
    throw new AppError('Forbidden: insufficient permissions', 403);
  }

  if (productId) {
    const product = await prisma.products.findUnique({
      where: { id: productId },
      select: { id: true, artisan_id: true },
    });
    if (!product) throw new AppError('Product not found', 404);
    if (product.artisan_id !== artisan.id) {
      throw new AppError('Product does not belong to this artisan', 400);
    }
  }
  return artisan;
}

export async function createCase(user, { artisan_id: requestedArtisanId, product_id, case_type }) {
  const artisan = await resolveCaseTarget(user, requestedArtisanId, product_id);
  const duplicate = await prisma.verification_cases.findFirst({
    where: {
      artisan_id: artisan.id,
      ...(product_id ? { product_id } : {}),
      status: { in: ['pending', 'in_review'] },
    },
  });
  if (duplicate) throw new AppError('An open verification case already exists for this target', 409);

  const created = await prisma.verification_cases.create({
    data: {
      artisan_id: artisan.id,
      product_id: product_id || null,
      case_type: case_type || 'artisan_profile',
      status: 'pending',
    },
  });
  await logAudit({
    actorId: user.id,
    action: 'VERIFICATION_CASE_CREATED',
    targetType: 'verification_case',
    targetId: created.id,
    metadata: { artisan_id: artisan.id, product_id: product_id || null, case_type: created.case_type },
  });
  return created;
}

async function ensureEvidenceSubmitterCanAccess(user, caseId) {
  const verificationCase = await prisma.verification_cases.findUnique({
    where: { id: caseId },
    include: {
      artisan_profiles: {
        select: { id: true, user_id: true, group_id: true, artisan_groups: { select: { coordinator_id: true } } },
      },
    },
  });
  if (!verificationCase) throw new AppError('Verification case not found', 404);
  if (!['pending', 'in_review', 'needs_more_info'].includes(verificationCase.status)) {
    throw new AppError('This verification case is no longer open', 409);
  }

  const profile = verificationCase.artisan_profiles;
  if (user.role === 'artisan' && profile?.user_id !== user.id) {
    throw new AppError('Forbidden: this verification case does not belong to you', 403);
  }
  if (user.role === 'coordinator' && profile?.artisan_groups?.coordinator_id !== user.id) {
    throw new AppError('Forbidden: this verification case is outside your coordinator group', 403);
  }
  return verificationCase;
}

export async function uploadEvidence(user, caseId, file, evidenceType) {
  if (!file) throw new AppError('Evidence file is required', 400);
  const verificationCase = await ensureEvidenceSubmitterCanAccess(user, caseId);
  const sha256Hash = crypto.createHash('sha256').update(file.buffer).digest('hex');
  const extension = file.originalname?.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'bin';
  const key = `cases/${caseId}/${randomUUID()}-${sha256Hash}.${extension}`;

  const storage = getStorage();
  const bucket = storage.storage.from(PRIVATE_BUCKET);
  const { error: uploadError } = await bucket.upload(key, file.buffer, {
    contentType: file.mimetype,
    cacheControl: '3600',
    upsert: false,
  });
  if (uploadError) throw new AppError(`Evidence upload failed: ${uploadError.message}`, 500);

  try {
    const result = await prisma.$transaction(async (tx) => {
      const evidence = await tx.verification_evidence.create({
        data: {
          case_id: caseId,
          submitted_by_id: user.id,
          evidence_type: evidenceType || 'document',
          private_object_key: key,
          sha256_hash: sha256Hash,
        },
      });
      const signals = generateVerificationSignals(file, evidenceType || 'document');
      await tx.verification_signals.createMany({
        data: signals.map((signal) => ({ case_id: caseId, ...signal })),
      });
      await tx.audit_log.create({
        data: {
          actor_id: user.id,
          action: 'VERIFICATION_EVIDENCE_UPLOADED',
          target_type: 'verification_evidence',
          target_id: evidence.id,
          metadata: { case_id: caseId, sha256_hash: sha256Hash, private_bucket: PRIVATE_BUCKET, private_object_key: key },
        },
      });
      return evidence;
    });
    return { evidence: result, sha256_hash: sha256Hash };
  } catch (error) {
    await bucket.remove([key]);
    throw error;
  }
}

export async function listMine(user, { limit, offset }) {
  let profileIds = [];
  if (user.role === 'artisan') {
    const profile = await prisma.artisan_profiles.findUnique({ where: { user_id: user.id }, select: { id: true } });
    if (profile) profileIds = [profile.id];
  } else if (user.role === 'coordinator') {
    const profiles = await prisma.artisan_profiles.findMany({
      where: { artisan_groups: { coordinator_id: user.id } },
      select: { id: true },
    });
    profileIds = profiles.map((profile) => profile.id);
  }

  const cases = await prisma.verification_cases.findMany({
    where: profileIds.length ? { artisan_id: { in: profileIds } } : { id: '00000000-0000-0000-0000-000000000000' },
    include: {
      review_decisions: { orderBy: { decided_at: 'desc' }, take: 1 },
    },
    orderBy: { created_at: 'desc' },
    skip: offset,
    take: limit,
  });
  return {
    cases: cases.map((item) => ({
      ...item,
      latest_review_feedback: item.review_decisions[0]?.reason || null,
      review_decisions: undefined,
    })),
    limit,
    offset,
  };
}

export async function listQueue({ status, limit, offset }) {
  const statuses = status ? [status] : ['pending', 'in_review'];
  const cases = await prisma.verification_cases.findMany({
    where: { status: { in: statuses } },
    include: {
      artisan_profiles: {
        select: {
          display_name: true,
          crafts: { select: { name: true } },
          regions: { select: { name: true } },
        },
      },
      verification_evidence: { select: { id: true } },
      verification_signals: {
        select: { signal_type: true, score: true, raw_payload: true, created_at: true },
        orderBy: { created_at: 'desc' },
      },
    },
    orderBy: { created_at: 'asc' },
    skip: offset,
    take: limit,
  });
  return {
    cases: cases.map((item) => ({
      id: item.id,
      artisan_id: item.artisan_id,
      product_id: item.product_id,
      case_type: item.case_type,
      status: item.status,
      risk_score: item.risk_score,
      risk_level: item.risk_level,
      created_at: item.created_at,
      artisan: item.artisan_profiles
        ? {
            display_name: item.artisan_profiles.display_name,
            craft: item.artisan_profiles.crafts?.name || null,
            region: item.artisan_profiles.regions?.name || null,
          }
        : null,
      evidence_count: item.verification_evidence.length,
      signal_summary: {
        count: item.verification_signals.length,
        highest_score: item.verification_signals.length
          ? Math.max(...item.verification_signals.map((signal) => Number(signal.score || 0)))
          : null,
        latest: item.verification_signals[0] || null,
      },
    })),
    limit,
    offset,
  };
}

async function createSignedUrls(evidence) {
  if (!evidence.length) return evidence;
  const storage = getStorage();
  const bucket = storage.storage.from(PRIVATE_BUCKET);
  return Promise.all(evidence.map(async (item) => {
    const { data, error } = await bucket.createSignedUrl(item.private_object_key, 300);
    if (error) throw new AppError(`Could not create evidence signed URL: ${error.message}`, 500);
    return {
      id: item.id,
      evidence_type: item.evidence_type,
      sha256_hash: item.sha256_hash,
      submitted_by_id: item.submitted_by_id,
      created_at: item.created_at,
      signed_url: data.signedUrl,
      expires_in_seconds: 300,
    };
  }));
}

export async function getCase(user, caseId) {
  const verificationCase = await prisma.verification_cases.findUnique({
    where: { id: caseId },
    include: {
      artisan_profiles: {
        select: {
          id: true,
          user_id: true,
          display_name: true,
          verification_status: true,
          group_id: true,
          artisan_groups: { select: { coordinator_id: true } },
          crafts: { select: { name: true } },
          regions: { select: { name: true } },
        },
      },
      verification_evidence: { orderBy: { created_at: 'asc' } },
      verification_signals: { orderBy: { created_at: 'asc' } },
      review_decisions: { orderBy: { decided_at: 'desc' } },
    },
  });
  if (!verificationCase) throw new AppError('Verification case not found', 404);

  const isSubmitterRole = user.role === 'artisan' || user.role === 'coordinator';
  if (isSubmitterRole) {
    const ownsAsArtisan = user.role === 'artisan' && verificationCase.artisan_profiles?.user_id === user.id;
    const ownsAsCoordinator = user.role === 'coordinator'
      && verificationCase.artisan_profiles?.artisan_groups?.coordinator_id === user.id;
    if (!ownsAsArtisan && !ownsAsCoordinator) {
      throw new AppError('Forbidden: this verification case does not belong to you', 403);
    }
  }

  const evidence = user.role === 'verifier' || user.role === 'admin'
    ? await createSignedUrls(verificationCase.verification_evidence)
    : verificationCase.verification_evidence.map((item) => ({
        id: item.id,
        evidence_type: item.evidence_type,
        sha256_hash: item.sha256_hash,
        submitted_by_id: item.submitted_by_id,
        created_at: item.created_at,
      }));

  const reviewDecisions = verificationCase.review_decisions.map((item) => ({
    id: item.id,
    reviewer_id: item.reviewer_id,
    decision: item.decision,
    notes: isSubmitterRole ? null : item.reason,
    decided_at: item.decided_at,
  }));
  return {
    case: {
      id: verificationCase.id,
      artisan_id: verificationCase.artisan_id,
      product_id: verificationCase.product_id,
      case_type: verificationCase.case_type,
      status: verificationCase.status,
      risk_score: verificationCase.risk_score,
      risk_level: verificationCase.risk_level,
      created_at: verificationCase.created_at,
      artisan: verificationCase.artisan_profiles,
    },
    evidence,
    verification_signals: verificationCase.verification_signals,
    review_decisions: isSubmitterRole
      ? reviewDecisions.map(({ id, decision, decided_at }) => ({ id, decision, decided_at }))
      : reviewDecisions,
  };
}

export async function submitDecision(user, caseId, { decision, notes }) {
  if (!['approved', 'rejected', 'needs_more_info'].includes(decision)) {
    throw new AppError('Invalid review decision', 400);
  }
  if (decision !== 'approved' && (!notes || !notes.trim())) {
    throw new AppError('Notes are required for rejected or needs_more_info decisions', 400);
  }

  const result = await prisma.$transaction(async (tx) => {
    const verificationCase = await tx.verification_cases.findUnique({
      where: { id: caseId },
      select: { id: true, artisan_id: true, status: true },
    });
    if (!verificationCase) throw new AppError('Verification case not found', 404);
    if (!verificationCase.artisan_id) throw new AppError('Verification case has no artisan target', 409);

    const review = await tx.review_decisions.create({
      data: {
        case_id: caseId,
        reviewer_id: user.id,
        decision,
        reason: notes?.trim() || null,
      },
    });
    await tx.verification_cases.update({
      where: { id: caseId },
      data: { status: decision },
    });
    await tx.artisan_profiles.update({
      where: { id: verificationCase.artisan_id },
      data: {
        verification_status: decision === 'approved'
          ? 'verified'
          : decision === 'rejected'
            ? 'rejected'
            : 'needs_more_info',
      },
    });
    await tx.audit_log.create({
      data: {
        actor_id: user.id,
        action: 'VERIFICATION_DECISION_RECORDED',
        target_type: 'verification_case',
        target_id: caseId,
        metadata: { decision, review_decision_id: review.id, notes: notes?.trim() || null },
      },
    });
    return review;
  });

  return result;
}
