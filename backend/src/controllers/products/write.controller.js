import { prisma } from '../../db/prisma.js';
import { logAudit } from '../../utils/audit.js';
import {
  assertProductOwnership,
  computeFairPrice,
  createProductSchema,
  handleError,
  productDetailSelect,
  PROTECTED_PRODUCT_FIELDS,
  resolveArtisanIdForCreate,
  serializeProduct,
  syncProductTags,
  toNumber,
  updateProductSchema,
  uuidSchema,
  validationErrorDetails,
} from './products.shared.js';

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
