import { z } from 'zod';
import * as verificationService from '../services/verification.service.js';
import { AppError } from '../utils/appError.js';

const uuidSchema = z.string().uuid();

function handleError(res, error) {
  if (error instanceof AppError) return res.status(error.statusCode).json({ error: error.message });
  console.error('Verification request failed:', error);
  return res.status(500).json({ error: 'Unable to complete verification request' });
}

export async function createCase(req, res) {
  const parsed = z.object({
    artisan_id: uuidSchema.optional(),
    product_id: uuidSchema.optional().nullable(),
    case_type: z.string().trim().min(1).max(100).optional().default('artisan_profile'),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid verification case request', details: parsed.error.issues });
  try {
    const verificationCase = await verificationService.createCase(req.user, parsed.data);
    return res.status(201).json({ case: verificationCase });
  } catch (error) { return handleError(res, error); }
}

export async function uploadEvidence(req, res) {
  if (!uuidSchema.safeParse(req.params.id).success) {
    return res.status(400).json({ error: 'Case id must be a valid UUID' });
  }
  const evidenceType = typeof req.body?.evidence_type === 'string'
    ? req.body.evidence_type.trim()
    : 'document';
  try {
    const result = await verificationService.uploadEvidence(req.user, req.params.id, req.file, evidenceType);
    return res.status(201).json(result);
  } catch (error) { return handleError(res, error); }
}

export async function listMine(req, res) {
  const parsed = z.object({
    limit: z.coerce.number().int().min(1).max(100).default(20),
    offset: z.coerce.number().int().min(0).default(0),
  }).safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid pagination', details: parsed.error.issues });
  try {
    return res.json(await verificationService.listMine(req.user, parsed.data));
  } catch (error) { return handleError(res, error); }
}

export async function listQueue(req, res) {
  const parsed = z.object({
    status: z.enum(['pending', 'in_review', 'approved', 'rejected', 'needs_more_info']).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    offset: z.coerce.number().int().min(0).default(0),
  }).safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid queue request', details: parsed.error.issues });
  try {
    return res.json(await verificationService.listQueue(parsed.data));
  } catch (error) { return handleError(res, error); }
}

export async function getCase(req, res) {
  if (!uuidSchema.safeParse(req.params.id).success) {
    return res.status(400).json({ error: 'Case id must be a valid UUID' });
  }
  try {
    return res.json(await verificationService.getCase(req.user, req.params.id));
  } catch (error) { return handleError(res, error); }
}

export async function submitDecision(req, res) {
  if (!uuidSchema.safeParse(req.params.id).success) {
    return res.status(400).json({ error: 'Case id must be a valid UUID' });
  }
  const parsed = z.object({
    decision: z.enum(['approved', 'rejected', 'needs_more_info']),
    notes: z.string().trim().max(5000).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid review decision', details: parsed.error.issues });
  try {
    const review = await verificationService.submitDecision(req.user, req.params.id, parsed.data);
    return res.status(201).json({ decision: review });
  } catch (error) { return handleError(res, error); }
}
