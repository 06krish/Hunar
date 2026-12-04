import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();
const uuidSchema = z.string().uuid();

const artisanPublicSelect = {
  id: true,
  display_name: true,
  slug: true,
  village_name: true,
  bio: true,
  profile_photo_url: true,
  verification_status: true,
  is_featured: true,
  created_at: true,
  regions: {
    select: {
      id: true,
      name: true,
      state: true,
      centroid_lat: true,
      centroid_lng: true,
      geojson_code: true,
    },
  },
  crafts: { select: { id: true, name: true, slug: true, description: true, region_id: true } },
};

const optionalText = (maxLength) =>
  z.string().trim().max(maxLength).nullable().optional();
const optionalUuid = z.string().uuid().nullable().optional();

const createProfileSchema = z.object({
  display_name: z.string().trim().min(1).max(255),
  village_name: optionalText(255),
  bio: z.string().trim().nullable().optional(),
  craft_id: optionalUuid,
  region_id: optionalUuid,
  profile_photo_url: optionalText(2048),
});

const updateProfileSchema = z.object({
  display_name: z.string().trim().min(1).max(255).optional(),
  village_name: optionalText(255),
  bio: z.string().trim().nullable().optional(),
  craft_id: optionalUuid,
  region_id: optionalUuid,
  profile_photo_url: optionalText(2048),
});

const createGroupSchema = z.object({
  name: z.string().trim().min(1).max(255),
  region_id: optionalUuid,
});

const linkArtisanSchema = z.object({
  artisan_profile_id: z.string().uuid(),
});

const paginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(24).default(12),
  offset: z.coerce.number().int().min(0).default(0),
});

const publicProductSelect = {
  id: true,
  title: true,
  description: true,
  category: true,
  price_inr: true,
  created_at: true,
  product_images: {
    select: { public_url: true, blurhash: true, display_order: true },
    orderBy: { display_order: 'asc' },
  },
};

function slugify(value) {
  const slug = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 200)
    .replace(/-$/g, '');

  return slug || `artisan-${randomUUID().slice(0, 8)}`;
}

async function findAvailableSlug(displayName) {
  const baseSlug = slugify(displayName);

  for (let suffix = 1; suffix <= 100; suffix += 1) {
    const slug = suffix === 1 ? baseSlug : `${baseSlug}-${suffix}`;
    const existing = await prisma.artisan_profiles.findUnique({
      where: { slug },
      select: { id: true },
    });

    if (!existing) {
      return slug;
    }
  }

  return null;
}

function sendValidationError(res, error) {
  return res.status(400).json({
    error: 'Invalid request',
    details: error.issues.map(({ path, message }) => ({ field: path.join('.'), message })),
  });
}

function getPaginationMeta(limit, offset, rows) {
  const hasMore = rows.length > limit;

  return {
    rows: rows.slice(0, limit),
    meta: {
      limit,
      offset,
      returned: Math.min(rows.length, limit),
      has_more: hasMore,
      next_offset: hasMore ? offset + limit : null,
    },
  };
}

router.get('/artisans', async (req, res) => {
  const querySchema = z.object({
    region_id: z.string().uuid().optional(),
    craft_id: z.string().uuid().optional(),
    featured: z.enum(['true', 'false']).optional(),
    ...paginationSchema.shape,
  });
  const parsedQuery = querySchema.safeParse(req.query);

  if (!parsedQuery.success) {
    return sendValidationError(res, parsedQuery.error);
  }

  const { region_id, craft_id, featured, limit, offset } = parsedQuery.data;
  const where = {
    ...(region_id ? { region_id } : {}),
    ...(craft_id ? { craft_id } : {}),
    ...(featured !== undefined ? { is_featured: featured === 'true' } : {}),
  };

  const rows = await prisma.artisan_profiles.findMany({
    where,
    select: artisanPublicSelect,
    orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    skip: offset,
  });
  const { rows: artisans, meta } = getPaginationMeta(limit, offset, rows);

  return res.json({ artisans, meta });
});

router.get('/artisans/featured', async (req, res) => {
  const parsedQuery = paginationSchema.safeParse(req.query);

  if (!parsedQuery.success) {
    return sendValidationError(res, parsedQuery.error);
  }

  const { limit, offset } = parsedQuery.data;
  const rows = await prisma.artisan_profiles.findMany({
    where: { is_featured: true },
    select: artisanPublicSelect,
    orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    skip: offset,
  });
  const { rows: artisans, meta } = getPaginationMeta(limit, offset, rows);

  return res.json({ artisans, meta });
});

router.get('/artisans/:slug/products', async (req, res) => {
  const parsedQuery = paginationSchema.safeParse(req.query);

  if (!parsedQuery.success) {
    return sendValidationError(res, parsedQuery.error);
  }

  const artisan = await prisma.artisan_profiles.findUnique({
    where: { slug: req.params.slug },
    select: { id: true },
  });

  if (!artisan) {
    return res.status(404).json({ error: 'Artisan not found' });
  }

  const { limit, offset } = parsedQuery.data;
  const rows = await prisma.products.findMany({
    where: { artisan_id: artisan.id, status: 'published' },
    select: publicProductSelect,
    orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    skip: offset,
  });
  const { rows: products, meta } = getPaginationMeta(limit, offset, rows);

  return res.json({ products, meta });
});

router.get('/artisans/:slug', async (req, res) => {
  const artisan = await prisma.artisan_profiles.findUnique({
    where: { slug: req.params.slug },
    select: {
      ...artisanPublicSelect,
      products: {
        where: { status: 'published' },
        select: publicProductSelect,
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
      },
    },
  });

  if (!artisan) {
    return res.status(404).json({ error: 'Artisan not found' });
  }

  return res.json({ artisan });
});

router.post(
  '/artisans/profile',
  requireAuth,
  requireRole('artisan'),
  async (req, res) => {
    const parsedBody = createProfileSchema.safeParse(req.body);

    if (!parsedBody.success) {
      return sendValidationError(res, parsedBody.error);
    }

    const existingProfile = await prisma.artisan_profiles.findUnique({
      where: { user_id: req.user.id },
      select: { id: true },
    });

    if (existingProfile) {
      return res.status(409).json({ error: 'An artisan profile already exists for this user' });
    }

    const slug = await findAvailableSlug(parsedBody.data.display_name);

    if (!slug) {
      return res.status(409).json({ error: 'Could not generate a unique artisan slug' });
    }

    const profile = await prisma.artisan_profiles.create({
      data: {
        ...parsedBody.data,
        user_id: req.user.id,
        slug,
        verification_status: 'unverified',
        is_featured: false,
      },
      select: artisanPublicSelect,
    });

    return res.status(201).json({ artisan: profile });
  },
);

router.patch(
  '/artisans/profile/:id',
  requireAuth,
  async (req, res) => {
    if (!uuidSchema.safeParse(req.params.id).success) {
      return res.status(400).json({ error: 'Profile id must be a valid UUID' });
    }

    const parsedBody = updateProfileSchema.safeParse(req.body);

    if (!parsedBody.success) {
      return sendValidationError(res, parsedBody.error);
    }

    const existingProfile = await prisma.artisan_profiles.findUnique({
      where: { id: req.params.id },
      select: {
        id: true,
        user_id: true,
        artisan_groups: { select: { coordinator_id: true } },
      },
    });

    if (!existingProfile) {
      return res.status(404).json({ error: 'Artisan profile not found' });
    }

    const isOwner =
      req.user.role === 'artisan' && existingProfile.user_id === req.user.id;
    const isCoordinator =
      req.user.role === 'coordinator' &&
      existingProfile.artisan_groups?.coordinator_id === req.user.id;

    if (!isOwner && !isCoordinator) {
      return res.status(403).json({ error: 'You cannot update this artisan profile' });
    }

    const profile = await prisma.artisan_profiles.update({
      where: { id: existingProfile.id },
      data: parsedBody.data,
      select: artisanPublicSelect,
    });

    return res.json({ artisan: profile });
  },
);

router.post(
  '/groups',
  requireAuth,
  requireRole('coordinator', 'admin'),
  async (req, res) => {
    const parsedBody = createGroupSchema.safeParse(req.body);

    if (!parsedBody.success) {
      return sendValidationError(res, parsedBody.error);
    }

    const group = await prisma.artisan_groups.create({
      data: {
        ...parsedBody.data,
        coordinator_id: req.user.id,
      },
      select: {
        id: true,
        name: true,
        region_id: true,
        coordinator_id: true,
        created_at: true,
      },
    });

    return res.status(201).json({ group });
  },
);

router.get(
  '/groups/mine',
  requireAuth,
  requireRole('coordinator', 'admin'),
  async (req, res) => {
    const groups = await prisma.artisan_groups.findMany({
      where: { coordinator_id: req.user.id },
      select: {
        id: true,
        name: true,
        region_id: true,
        coordinator_id: true,
        created_at: true,
        regions: { select: { id: true, name: true, state: true } },
        artisan_profiles: {
          select: { id: true, display_name: true, slug: true },
          orderBy: { display_name: 'asc' },
        },
      },
      orderBy: { created_at: 'desc' },
    });

    return res.json({ groups });
  },
);

router.post(
  '/groups/:id/artisans',
  requireAuth,
  requireRole('coordinator', 'admin'),
  async (req, res) => {
    if (!uuidSchema.safeParse(req.params.id).success) {
      return res.status(400).json({ error: 'Group id must be a valid UUID' });
    }

    const parsedBody = linkArtisanSchema.safeParse(req.body);

    if (!parsedBody.success) {
      return sendValidationError(res, parsedBody.error);
    }

    const group = await prisma.artisan_groups.findUnique({
      where: { id: req.params.id },
      select: { id: true, coordinator_id: true },
    });

    if (!group) {
      return res.status(404).json({ error: 'Group not found' });
    }

    if (req.user.role !== 'admin' && group.coordinator_id !== req.user.id) {
      return res.status(403).json({ error: 'You do not own this group' });
    }

    const artisan = await prisma.artisan_profiles.findUnique({
      where: { id: parsedBody.data.artisan_profile_id },
      select: { id: true },
    });

    if (!artisan) {
      return res.status(404).json({ error: 'Artisan profile not found' });
    }

    const updatedArtisan = await prisma.artisan_profiles.update({
      where: { id: artisan.id },
      data: { group_id: group.id },
      select: { id: true, group_id: true, display_name: true, slug: true },
    });

    return res.json({ artisan: updatedArtisan });
  },
);

export default router;
