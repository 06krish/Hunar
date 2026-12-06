import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { AppError } from '../utils/appError.js';
import { logAudit } from '../utils/audit.js';
import { removeUploadedImages, uploadProductImage as uploadImageToStorage } from '../services/mediaService.js';
import { generateAiDraft as generateAiDraftSuggestion } from '../services/aiDraftMock.js';

const uuidSchema = z.string().uuid();
const PROTECTED_PRODUCT_FIELDS = ['status', 'artisan_id', 'approved_by_id', 'approved_at'];

const emptyToUndefined = (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value);

const listProductsQuerySchema = z.object({
  limit: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(50).default(12)),
  offset: z.preprocess(emptyToUndefined, z.coerce.number().int().min(0).default(0)),
  search: z.preprocess(emptyToUndefined, z.string().trim().min(1).max(200).optional()),
  category: z.preprocess(emptyToUndefined, z.string().trim().min(1).max(100).optional()),
  craft_id: z.preprocess(emptyToUndefined, z.string().uuid().optional()),
  region_id: z.preprocess(emptyToUndefined, z.string().uuid().optional()),
  min_price: z.preprocess(emptyToUndefined, z.coerce.number().finite().min(0).optional()),
  max_price: z.preprocess(emptyToUndefined, z.coerce.number().finite().min(0).optional()),
});

const paginationQuerySchema = z.object({
  limit: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(50).default(12)),
  offset: z.preprocess(emptyToUndefined, z.coerce.number().int().min(0).default(0)),
});

const createProductSchema = z.object({
  title: z.string().trim().min(1).max(255),
  description: z.string().trim().nullable().optional(),
  category: z.string().trim().min(1).max(100).nullable().optional(),
  craft_id: z.string().uuid().nullable().optional(),
  price_inr: z.coerce.number().finite().positive(),
  tags: z.array(z.string().trim().min(1).max(100)).max(25).optional(),
  artisan_id: z.string().uuid().optional(),
});

const updateProductSchema = z.object({
  title: z.string().trim().min(1).max(255).optional(),
  description: z.string().trim().nullable().optional(),
  category: z.string().trim().min(1).max(100).nullable().optional(),
  price_inr: z.coerce.number().finite().positive().optional(),
  craft_id: z.string().uuid().nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(100)).max(25).optional(),
  is_ai_generated: z.boolean().optional(),
});

const publicImageSelect = {
  id: true,
  public_url: true,
  blurhash: true,
  is_spin_frame: true,
  display_order: true,
};

const productListSelect = {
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

const productDetailSelect = {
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

function toNumber(value) {
  return value == null ? null : Number(value);
}

function serializeProduct(product) {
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

function validationErrorDetails(error) {
  return error.issues.map(({ path, message }) => ({
    field: path.join('.'),
    message,
  }));
}

function handleError(res, err) {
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

async function resolveArtisanIdForCreate(user, requestedArtisanId) {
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

async function assertProductOwnership(user, productId, { allowAdmin = false } = {}) {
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

async function computeFairPrice({ craftId, category, priceInr, db = prisma }) {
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

async function syncProductTags(tx, productId, rawTags, { replace = false } = {}) {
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

export async function validateImageUploadTarget(req, res, next) {
  if (!uuidSchema.safeParse(req.params.id).success) {
    return res.status(400).json({ error: 'Product id must be a valid UUID' });
  }
  try {
    await assertProductOwnership(req.user, req.params.id);
    return next();
  } catch (err) {
    return handleError(res, err);
  }
}

export async function listProducts(req, res) {
  const parsed = listProductsQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({
      error: 'Invalid query parameters',
      details: validationErrorDetails(parsed.error),
    });
  }

  const { limit, offset, search, category, craft_id, region_id, min_price, max_price } = parsed.data;

  if (min_price !== undefined && max_price !== undefined && min_price > max_price) {
    return res.status(400).json({ error: 'min_price cannot be greater than max_price' });
  }

  const where = {
    status: 'published',
    ...(search
      ? {
          OR: [
            { title: { contains: search, mode: 'insensitive' } },
            { description: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
    ...(category ? { category: { equals: category, mode: 'insensitive' } } : {}),
    ...(craft_id ? { craft_id } : {}),
    ...(region_id ? { artisan_profiles: { region_id } } : {}),
    ...(min_price !== undefined || max_price !== undefined
      ? {
          price_inr: {
            ...(min_price !== undefined ? { gte: min_price } : {}),
            ...(max_price !== undefined ? { lte: max_price } : {}),
          },
        }
      : {}),
  };

  try {
    const [rows, total] = await Promise.all([
      prisma.products.findMany({
        where,
        select: productListSelect,
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
        take: limit,
        skip: offset,
      }),
      prisma.products.count({ where }),
    ]);

    return res.json({
      items: rows.map(serializeProduct),
      total,
      limit,
      offset,
    });
  } catch (err) {
    return handleError(res, err);
  }
}

export async function getMyProducts(req, res) {
  const parsed = paginationQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({
      error: 'Invalid pagination parameters',
      details: validationErrorDetails(parsed.error),
    });
  }

  const { limit, offset } = parsed.data;

  try {
    const profile = await prisma.artisan_profiles.findUnique({
      where: { user_id: req.user.id },
      select: { id: true },
    });

    if (!profile) {
      return res.json({ items: [], total: 0, limit, offset });
    }

    const where = { artisan_id: profile.id };
    const [rows, total] = await Promise.all([
      prisma.products.findMany({
        where,
        select: productDetailSelect,
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
        take: limit,
        skip: offset,
      }),
      prisma.products.count({ where }),
    ]);

    return res.json({
      items: rows.map(serializeProduct),
      total,
      limit,
      offset,
    });
  } catch (err) {
    return handleError(res, err);
  }
}

export async function getProductById(req, res) {
  if (!uuidSchema.safeParse(req.params.id).success) {
    return res.status(400).json({ error: 'Product id must be a valid UUID' });
  }

  try {
    const product = await prisma.products.findUnique({
      where: { id: req.params.id },
      select: productDetailSelect,
    });

    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    if (product.status !== 'published') {
      const isOwningArtisan = Boolean(
        req.user && product.artisan_profiles?.user_id === req.user.id,
      );
      const isAdmin = req.user?.role === 'admin';

      if (!isOwningArtisan && !isAdmin) {
        return res.status(404).json({ error: 'Product not found' });
      }
    }

    return res.json({ product: serializeProduct(product) });
  } catch (err) {
    return handleError(res, err);
  }
}

export async function createProduct(req, res) {
  const parsed = createProductSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: 'Invalid product payload',
      details: validationErrorDetails(parsed.error),
    });
  }

  const {
    title,
    description = null,
    category = null,
    craft_id: craftId = null,
    price_inr: priceInr,
    tags = [],
    artisan_id: requestedArtisanId,
  } = parsed.data;

  try {
    const artisanId = await resolveArtisanIdForCreate(req.user, requestedArtisanId);

    if (craftId) {
      const craft = await prisma.crafts.findUnique({
        where: { id: craftId },
        select: { id: true },
      });
      if (!craft) {
        return res.status(404).json({ error: 'Craft not found' });
      }
    }

    const fairPrice = await computeFairPrice({
      craftId,
      category,
      priceInr,
    });

    const createdProduct = await prisma.$transaction(async (tx) => {
      const product = await tx.products.create({
        data: {
          artisan_id: artisanId,
          craft_id: craftId,
          title,
          description,
          category,
          price_inr: priceInr.toFixed(2),
          fair_price_min: fairPrice.fair_price_min,
          fair_price_max: fairPrice.fair_price_max,
          underprice_warned: fairPrice.underprice_warned,
          status: 'draft',
          is_ai_generated: false,
        },
      });

      if (tags.length > 0) {
        await syncProductTags(tx, product.id, tags);
      }

      return tx.products.findUnique({
        where: { id: product.id },
        select: productDetailSelect,
      });
    });

    await logAudit({
      actorId: req.user.id,
      action: 'PRODUCT_CREATED',
      targetType: 'product',
      targetId: createdProduct.id,
      metadata: {
        artisan_id: artisanId,
        underprice_warned: createdProduct.underprice_warned,
      },
    });

    return res.status(201).json({ product: serializeProduct(createdProduct) });
  } catch (err) {
    return handleError(res, err);
  }
}

export async function uploadProductImage(req, res) {
  const file = req.file || req.files?.image?.[0] || req.files?.file?.[0];
  if (!file) {
    return res.status(400).json({ error: 'Image file is required (form field: "image")' });
  }

  let requestedDisplayOrder;
  if (req.body?.display_order !== undefined && req.body.display_order !== '') {
    const orderParsed = z.coerce.number().int().min(0).max(1000).safeParse(req.body.display_order);
    if (!orderParsed.success) {
      return res.status(400).json({ error: 'display_order must be a non-negative integer' });
    }
    requestedDisplayOrder = orderParsed.data;
  }

  let uploaded = null;
  try {
    uploaded = await uploadImageToStorage({
      productId: req.params.id,
      fileBuffer: file.buffer,
      mimeType: file.mimetype,
    });

    const imageRecord = await prisma.$transaction(async (tx) => {
      let displayOrder = requestedDisplayOrder;
      if (displayOrder === undefined) {
        const aggregate = await tx.product_images.aggregate({
          where: { product_id: req.params.id },
          _max: { display_order: true },
        });
        displayOrder = (aggregate._max.display_order ?? -1) + 1;
      }

      return tx.product_images.create({
        data: {
          product_id: req.params.id,
          original_private_key: uploaded.originalPrivateKey,
          sha256_hash: uploaded.sha256Hash,
          public_url: uploaded.publicUrl,
          display_order: displayOrder,
          is_spin_frame: false,
        },
        select: {
          id: true,
          product_id: true,
          sha256_hash: true,
          public_url: true,
          blurhash: true,
          is_spin_frame: true,
          display_order: true,
          created_at: true,
        },
      });
    });

    await logAudit({
      actorId: req.user.id,
      action: 'PRODUCT_IMAGE_UPLOADED',
      targetType: 'product_image',
      targetId: imageRecord.id,
      metadata: {
        product_id: req.params.id,
        sha256_hash: imageRecord.sha256_hash,
      },
    });

    return res.status(201).json({ image: imageRecord });
  } catch (err) {
    if (uploaded) {
      await removeUploadedImages({
        originalPrivateKey: uploaded.originalPrivateKey,
        publicKey: uploaded.publicKey,
      });
    }
    return handleError(res, err);
  }
}

export async function generateAiDraft(req, res) {
  if (!uuidSchema.safeParse(req.params.id).success) {
    return res.status(400).json({ error: 'Product id must be a valid UUID' });
  }

  try {
    await assertProductOwnership(req.user, req.params.id);

    const product = await prisma.products.findUnique({
      where: { id: req.params.id },
      select: {
        id: true,
        title: true,
        description: true,
        category: true,
        price_inr: true,
        crafts: {
          select: {
            id: true,
            name: true,
            slug: true,
            description: true,
            regions: {
              select: { id: true, name: true, state: true },
            },
          },
        },
        artisan_profiles: {
          select: {
            id: true,
            display_name: true,
            village_name: true,
            regions: {
              select: { id: true, name: true, state: true },
            },
            crafts: {
              select: {
                id: true,
                name: true,
                slug: true,
                description: true,
              },
            },
          },
        },
        product_tags: {
          select: {
            tags: { select: { name: true } },
          },
        },
        _count: {
          select: { product_images: true },
        },
      },
    });

    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const effectiveCraft = product.crafts || product.artisan_profiles?.crafts || null;
    const effectiveRegion =
      product.crafts?.regions || product.artisan_profiles?.regions || null;
    const existingTags = product.product_tags
      .map((item) => item.tags?.name)
      .filter(Boolean);

    const suggestion = generateAiDraftSuggestion({
      product: {
        ...product,
        price_inr: toNumber(product.price_inr),
      },
      craft: effectiveCraft,
      region: effectiveRegion,
      artisanProfile: product.artisan_profiles,
      existingTags,
      imageCount: product._count.product_images,
    });

    return res.json({
      product_id: product.id,
      applied: false,
      suggestion,
    });
  } catch (err) {
    return handleError(res, err);
  }
}

export async function updateProduct(req, res) {
  if (!uuidSchema.safeParse(req.params.id).success) {
    return res.status(400).json({ error: 'Product id must be a valid UUID' });
  }

  const body = req.body ?? {};
  const attemptedProtected = PROTECTED_PRODUCT_FIELDS.filter((field) =>
    Object.prototype.hasOwnProperty.call(body, field),
  );
  if (attemptedProtected.length > 0) {
    return res.status(400).json({
      error: `Cannot update protected field(s): ${attemptedProtected.join(', ')}`,
    });
  }

  const parsed = updateProductSchema.safeParse(body);
  if (!parsed.success) {
    return res.status(400).json({
      error: 'Invalid product update payload',
      details: validationErrorDetails(parsed.error),
    });
  }

  if (Object.keys(parsed.data).length === 0) {
    return res.status(400).json({ error: 'At least one updatable field is required' });
  }

  try {
    const existing = await assertProductOwnership(req.user, req.params.id);

    const {
      title,
      description,
      category,
      price_inr: priceInr,
      craft_id: craftId,
      tags,
      is_ai_generated: isAiGenerated,
    } = parsed.data;

    if (craftId) {
      const craft = await prisma.crafts.findUnique({
        where: { id: craftId },
        select: { id: true },
      });
      if (!craft) {
        return res.status(404).json({ error: 'Craft not found' });
      }
    }

    const updateData = {};
    if (title !== undefined) updateData.title = title;
    if (description !== undefined) updateData.description = description;
    if (category !== undefined) updateData.category = category;
    if (craftId !== undefined) updateData.craft_id = craftId;
    if (priceInr !== undefined) updateData.price_inr = priceInr.toFixed(2);
    if (isAiGenerated !== undefined) updateData.is_ai_generated = isAiGenerated;

    const shouldRecalculateFairPrice =
      priceInr !== undefined || craftId !== undefined || category !== undefined;

    if (shouldRecalculateFairPrice) {
      const effectiveCraftId = craftId !== undefined ? craftId : existing.craft_id;
      const effectiveCategory = category !== undefined ? category : existing.category;
      const effectivePrice =
        priceInr !== undefined ? priceInr : toNumber(existing.price_inr);

      const fairPrice = await computeFairPrice({
        craftId: effectiveCraftId,
        category: effectiveCategory,
        priceInr: effectivePrice,
      });

      updateData.fair_price_min = fairPrice.fair_price_min;
      updateData.fair_price_max = fairPrice.fair_price_max;
      updateData.underprice_warned = fairPrice.underprice_warned;
    }

    const updatedProduct = await prisma.$transaction(async (tx) => {
      if (Object.keys(updateData).length > 0) {
        await tx.products.update({
          where: { id: existing.id },
          data: updateData,
        });
      }

      if (tags !== undefined) {
        await syncProductTags(tx, existing.id, tags, { replace: true });
      }

      return tx.products.findUnique({
        where: { id: existing.id },
        select: productDetailSelect,
      });
    });

    await logAudit({
      actorId: req.user.id,
      action: 'PRODUCT_UPDATED',
      targetType: 'product',
      targetId: updatedProduct.id,
      metadata: {
        updated_fields: Object.keys(parsed.data),
      },
    });

    return res.json({ product: serializeProduct(updatedProduct) });
  } catch (err) {
    return handleError(res, err);
  }
}

export async function publishProduct(req, res) {
  if (!uuidSchema.safeParse(req.params.id).success) {
    return res.status(400).json({ error: 'Product id must be a valid UUID' });
  }

  try {
    const existing = await assertProductOwnership(req.user, req.params.id, {
      allowAdmin: true,
    });

    if (!existing.title || existing.title.trim().length === 0) {
      return res.status(400).json({ error: 'Product must have a non-empty title before publishing' });
    }

    const price = toNumber(existing.price_inr);
    if (price === null || !Number.isFinite(price) || price <= 0) {
      return res.status(400).json({ error: 'Product must have a positive price_inr before publishing' });
    }

    const allowPublishWithoutImages = process.env.ALLOW_PUBLISH_WITHOUT_IMAGES === 'true';
    if (!allowPublishWithoutImages && existing._count.product_images < 1) {
      return res.status(400).json({
        error: 'Product must have at least one image before publishing',
      });
    }

    const publishedProduct = await prisma.products.update({
      where: { id: existing.id },
      data: {
        status: 'published',
        approved_by_id: req.user.id,
        approved_at: new Date(),
      },
      select: productDetailSelect,
    });

    await logAudit({
      actorId: req.user.id,
      action: 'PRODUCT_PUBLISHED',
      targetType: 'product',
      targetId: publishedProduct.id,
      metadata: {
        approved_by_id: req.user.id,
      },
    });

    return res.json({ product: serializeProduct(publishedProduct) });
  } catch (err) {
    return handleError(res, err);
  }
}
