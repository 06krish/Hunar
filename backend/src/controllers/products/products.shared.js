import { z } from 'zod';
import { prisma } from '../../db/prisma.js';
import { AppError } from '../../utils/appError.js';

export const uuidSchema = z.string().uuid();
export const PROTECTED_PRODUCT_FIELDS = ['status', 'artisan_id', 'approved_by_id', 'approved_at'];

const emptyToUndefined = (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value);

export const listProductsQuerySchema = z.object({
  limit: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(50).default(12)),
  offset: z.preprocess(emptyToUndefined, z.coerce.number().int().min(0).default(0)),
  search: z.preprocess(emptyToUndefined, z.string().trim().min(1).max(200).optional()),
  category: z.preprocess(emptyToUndefined, z.string().trim().min(1).max(100).optional()),
  craft_id: z.preprocess(emptyToUndefined, z.string().uuid().optional()),
  region_id: z.preprocess(emptyToUndefined, z.string().uuid().optional()),
  min_price: z.preprocess(emptyToUndefined, z.coerce.number().finite().min(0).optional()),
  max_price: z.preprocess(emptyToUndefined, z.coerce.number().finite().min(0).optional()),
});

export const paginationQuerySchema = z.object({
  limit: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(50).default(12)),
  offset: z.preprocess(emptyToUndefined, z.coerce.number().int().min(0).default(0)),
});

export const createProductSchema = z.object({
  title: z.string().trim().min(1).max(255),
  description: z.string().trim().nullable().optional(),
  category: z.string().trim().min(1).max(100).nullable().optional(),
  craft_id: z.string().uuid().nullable().optional(),
  price_inr: z.coerce.number().finite().positive(),
  tags: z.array(z.string().trim().min(1).max(100)).max(25).optional(),
  artisan_id: z.string().uuid().optional(),
});

export const updateProductSchema = z.object({
  title: z.string().trim().min(1).max(255).optional(),
  description: z.string().trim().nullable().optional(),
  category: z.string().trim().min(1).max(100).nullable().optional(),
  price_inr: z.coerce.number().finite().positive().optional(),
  craft_id: z.string().uuid().nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(100)).max(25).optional(),
  is_ai_generated: z.boolean().optional(),
});

export const publicImageSelect = {
  id: true,
  public_url: true,
  blurhash: true,
  is_spin_frame: true,
  display_order: true,
};

export const productListSelect = {
  id: true,
  artisan_id: true,
  craft_id: true,
  title: true,
  description: true,
  category: true,
  price_inr: true,
  fair_price_min: true,
  fair_price_max: true,
  underprice_warned: true,
  status: true,
  is_ai_generated: true,
  approved_at: true,
  created_at: true,
  product_images: {
    select: publicImageSelect,
    orderBy: [{ display_order: 'asc' }, { created_at: 'asc' }],
  },
  crafts: {
    select: {
      id: true,
      name: true,
      slug: true,
    },
  },
  artisan_profiles: {
    select: {
      id: true,
      slug: true,
      display_name: true,
      village_name: true,
      verification_status: true,
      regions: {
        select: {
          id: true,
          name: true,
          state: true,
        },
      },
    },
  },
};

export const productDetailSelect = {
  id: true,
  artisan_id: true,
  craft_id: true,
  title: true,
  description: true,
  category: true,
  price_inr: true,
  fair_price_min: true,
  fair_price_max: true,
  underprice_warned: true,
  status: true,
  is_ai_generated: true,
  approved_by_id: true,
  approved_at: true,
  created_at: true,
  product_images: {
    select: {
      ...publicImageSelect,
      created_at: true,
    },
    orderBy: [{ display_order: 'asc' }, { created_at: 'asc' }],
  },
  crafts: {
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      region_id: true,
    },
  },
  product_tags: {
    select: {
      product_id: true,
      tag_id: true,
      tags: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  },
  artisan_profiles: {
    select: {
      id: true,
      user_id: true,
      slug: true,
      display_name: true,
      village_name: true,
      verification_status: true,
      regions: {
        select: {
          id: true,
          name: true,
          state: true,
          geojson_code: true,
        },
      },
    },
  },
};

export function toNumber(value) {
  return value == null ? null : Number(value);
}

export function serializeProduct(product) {
  if (!product) return product;

  let sanitizedArtisan = product.artisan_profiles;
  if (sanitizedArtisan) {
    const { user_id: _userId, artisan_groups: _groups, ...publicArtisan } = sanitizedArtisan;
    sanitizedArtisan = publicArtisan;
  }

  return {
    ...product,
    price_inr: toNumber(product.price_inr),
    fair_price_min: toNumber(product.fair_price_min),
    fair_price_max: toNumber(product.fair_price_max),
    ...(product.product_images
      ? {
          product_images: product.product_images.map(
            ({ original_private_key: _privateKey, ...publicImage }) => publicImage,
          ),
        }
      : {}),
    ...(sanitizedArtisan !== undefined ? { artisan_profiles: sanitizedArtisan } : {}),
  };
}

export function validationErrorDetails(error) {
  return error.issues.map(({ path, message }) => ({
    field: path.join('.'),
    message,
  }));
}

export function handleError(res, err) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ error: err.message });
  }
  if (err?.code === 'P2003') {
    return res.status(400).json({ error: 'Invalid related resource reference' });
  }
  if (err?.code === 'P2025') {
    return res.status(404).json({ error: 'Product not found' });
  }
  console.error('Product request failed:', err);
  return res.status(500).json({ error: 'Unable to complete product request' });
}

export async function resolveArtisanIdForCreate(user, requestedArtisanId) {
  if (user.role === 'artisan') {
    const profile = await prisma.artisan_profiles.findUnique({
      where: { user_id: user.id },
      select: { id: true },
    });
    if (!profile) {
      throw new AppError('Artisan profile not found for this account', 404);
    }
    return profile.id;
  }

  if (user.role === 'coordinator') {
    if (requestedArtisanId) {
      const profile = await prisma.artisan_profiles.findUnique({
        where: { id: requestedArtisanId },
        select: {
          id: true,
          artisan_groups: { select: { coordinator_id: true } },
        },
      });
      if (!profile) {
        throw new AppError('Artisan profile not found', 404);
      }
      if (profile.artisan_groups?.coordinator_id !== user.id) {
        throw new AppError('Forbidden: you do not coordinate this artisan', 403);
      }
      return profile.id;
    }

    const ownProfile = await prisma.artisan_profiles.findUnique({
      where: { user_id: user.id },
      select: { id: true },
    });
    if (!ownProfile) {
      throw new AppError('artisan_id of a coordinated artisan is required', 400);
    }
    return ownProfile.id;
  }

  throw new AppError('Forbidden: insufficient permissions', 403);
}

export async function assertProductOwnership(user, productId, { allowAdmin = false } = {}) {
  const product = await prisma.products.findUnique({
    where: { id: productId },
    select: {
      id: true,
      artisan_id: true,
      craft_id: true,
      title: true,
      description: true,
      category: true,
      price_inr: true,
      status: true,
      artisan_profiles: {
        select: {
          id: true,
          user_id: true,
          artisan_groups: { select: { coordinator_id: true } },
        },
      },
      _count: {
        select: { product_images: true },
      },
    },
  });

  if (!product) {
    throw new AppError('Product not found', 404);
  }

  const isOwner = Boolean(
    product.artisan_profiles?.user_id && product.artisan_profiles.user_id === user.id,
  );
  const isCoordinator = Boolean(
    user.role === 'coordinator' &&
      product.artisan_profiles?.artisan_groups?.coordinator_id === user.id,
  );
  const isAdmin = Boolean(allowAdmin && user.role === 'admin');

  if (!isOwner && !isCoordinator && !isAdmin) {
    throw new AppError('Forbidden: you do not have permission to modify this product', 403);
  }

  return product;
}

export async function computeFairPrice({ craftId, category, priceInr, db = prisma }) {
  const normalizedCategory = category?.trim() || null;
  let references = [];

  if (craftId && normalizedCategory) {
    references = await db.price_references.findMany({
      where: {
        craft_id: craftId,
        category: { equals: normalizedCategory, mode: 'insensitive' },
      },
      select: { min_price: true, max_price: true },
    });
  }

  if (references.length === 0 && craftId) {
    references = await db.price_references.findMany({
      where: { craft_id: craftId },
      select: { min_price: true, max_price: true },
    });
  }

  if (references.length === 0 && normalizedCategory) {
    references = await db.price_references.findMany({
      where: { category: { equals: normalizedCategory, mode: 'insensitive' } },
      select: { min_price: true, max_price: true },
    });
  }

  if (references.length === 0) {
    return {
      fair_price_min: null,
      fair_price_max: null,
      underprice_warned: false,
    };
  }

  const minValues = references
    .map((ref) => toNumber(ref.min_price))
    .filter((val) => val !== null && Number.isFinite(val));
  const maxValues = references
    .map((ref) => toNumber(ref.max_price))
    .filter((val) => val !== null && Number.isFinite(val));

  const fairPriceMin = minValues.length > 0 ? Math.min(...minValues) : null;
  const fairPriceMax = maxValues.length > 0 ? Math.max(...maxValues) : null;

  return {
    fair_price_min: fairPriceMin !== null ? fairPriceMin.toFixed(2) : null,
    fair_price_max: fairPriceMax !== null ? fairPriceMax.toFixed(2) : null,
    underprice_warned:
      fairPriceMin !== null && priceInr != null ? Number(priceInr) < fairPriceMin : false,
  };
}

export async function syncProductTags(tx, productId, rawTags, { replace = false } = {}) {
  const normalizedTags = [
    ...new Set(
      rawTags
        .map((tag) => tag.trim().toLowerCase())
        .filter((tag) => tag.length > 0),
    ),
  ];

  if (replace) {
    await tx.product_tags.deleteMany({ where: { product_id: productId } });
  }

  if (normalizedTags.length === 0) {
    return;
  }

  const tagIds = [];
  for (const name of normalizedTags) {
    let tag = await tx.tags.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
      select: { id: true },
    });
    if (!tag) {
      tag = await tx.tags.upsert({
        where: { name },
        update: {},
        create: { name },
        select: { id: true },
      });
    }
    tagIds.push(tag.id);
  }

  await tx.product_tags.createMany({
    data: tagIds.map((tagId) => ({
      product_id: productId,
      tag_id: tagId,
    })),
    skipDuplicates: true,
  });
}

