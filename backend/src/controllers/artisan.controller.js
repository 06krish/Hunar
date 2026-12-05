import * as artisanService from '../services/artisan.service.js';
import {
  artisanListQuerySchema,
  createGroupSchema,
  createProfileSchema,
  linkArtisanSchema,
  paginationSchema,
  updateProfileSchema,
  uuidSchema,
  validationErrorDetails,
} from '../validators/artisan.schemas.js';

function sendValidationError(res, error) {
  return res.status(400).json({
    error: 'Invalid request',
    details: validationErrorDetails(error),
  });
}

function handleError(res, error) {
  if (error instanceof artisanService.ArtisanServiceError) {
    return res.status(error.statusCode).json({ error: error.message });
  }
  console.error('Artisan request failed:', error);
  return res.status(500).json({ error: 'Unable to complete artisan request' });
}

export async function listArtisans(req, res) {
  const parsed = artisanListQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendValidationError(res, parsed.error);
  try {
    const { rows: artisans, meta } = await artisanService.listArtisans(parsed.data);
    return res.json({ artisans, meta });
  } catch (error) { return handleError(res, error); }
}

export async function listFeaturedArtisans(req, res) {
  const parsed = paginationSchema.safeParse(req.query);
  if (!parsed.success) return sendValidationError(res, parsed.error);
  try {
    const { rows: artisans, meta } = await artisanService.listFeaturedArtisans(parsed.data);
    return res.json({ artisans, meta });
  } catch (error) { return handleError(res, error); }
}

export async function listArtisanProducts(req, res) {
  const parsed = paginationSchema.safeParse(req.query);
  if (!parsed.success) return sendValidationError(res, parsed.error);
  try {
    const { rows: products, meta } = await artisanService.listArtisanProducts(req.params.slug, parsed.data);
    return res.json({ products, meta });
  } catch (error) { return handleError(res, error); }
}

export async function getArtisan(req, res) {
  try {
    const artisan = await artisanService.getArtisan(req.params.slug);
    return res.json({ artisan });
  } catch (error) { return handleError(res, error); }
}

export async function createProfile(req, res) {
  const parsed = createProfileSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);
  try {
    const artisan = await artisanService.createArtisanProfile(req.user.id, parsed.data);
    return res.status(201).json({ artisan });
  } catch (error) { return handleError(res, error); }
}

export async function updateProfile(req, res) {
  if (!uuidSchema.safeParse(req.params.id).success) {
    return res.status(400).json({ error: 'Profile id must be a valid UUID' });
  }
  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);
  try {
    const artisan = await artisanService.updateArtisanProfile(req.user, req.params.id, parsed.data);
    return res.json({ artisan });
  } catch (error) { return handleError(res, error); }
}

export async function createGroup(req, res) {
  const parsed = createGroupSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);
  try {
    const group = await artisanService.createGroup(req.user.id, parsed.data);
    return res.status(201).json({ group });
  } catch (error) { return handleError(res, error); }
}

export async function listMyGroups(req, res) {
  try {
    const groups = await artisanService.listMyGroups(req.user.id);
    return res.json({ groups });
  } catch (error) { return handleError(res, error); }
}

export async function addArtisanToGroup(req, res) {
  if (!uuidSchema.safeParse(req.params.id).success) {
    return res.status(400).json({ error: 'Group id must be a valid UUID' });
  }
  const parsed = linkArtisanSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);
  try {
    const artisan = await artisanService.addArtisanToGroup(req.user, req.params.id, parsed.data.artisan_profile_id);
    return res.json({ artisan });
  } catch (error) { return handleError(res, error); }
}
