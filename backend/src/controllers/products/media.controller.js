import { z } from 'zod';
import { prisma } from '../../db/prisma.js';
import { logAudit } from '../../utils/audit.js';
import { removeUploadedImages, uploadProductImage as uploadImageToStorage } from '../../services/mediaService.js';
import { assertProductOwnership, handleError, uuidSchema } from './products.shared.js';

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
