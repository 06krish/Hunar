import { z } from 'zod';

export const uuidSchema = z.string().uuid();
export const paginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(24).default(12),
  offset: z.coerce.number().int().min(0).default(0),
});

const optionalText = (maxLength) => z.string().trim().max(maxLength).nullable().optional();
const optionalUuid = z.string().uuid().nullable().optional();

export const artisanListQuerySchema = z.object({
  region_id: z.string().uuid().optional(),
  craft_id: z.string().uuid().optional(),
  featured: z.enum(['true', 'false']).optional(),
  ...paginationSchema.shape,
});

export const createProfileSchema = z.object({
  display_name: z.string().trim().min(1).max(255),
  village_name: optionalText(255),
  bio: z.string().trim().nullable().optional(),
  craft_id: optionalUuid,
  region_id: optionalUuid,
  profile_photo_url: optionalText(2048),
});

export const updateProfileSchema = z.object({
  display_name: z.string().trim().min(1).max(255).optional(),
  village_name: optionalText(255),
  bio: z.string().trim().nullable().optional(),
  craft_id: optionalUuid,
  region_id: optionalUuid,
  profile_photo_url: optionalText(2048),
});

export const createGroupSchema = z.object({
  name: z.string().trim().min(1).max(255),
  region_id: optionalUuid,
});

export const linkArtisanSchema = z.object({ artisan_profile_id: z.string().uuid() });

export function validationErrorDetails(error) {
  return error.issues.map(({ path, message }) => ({ field: path.join('.'), message }));
}
