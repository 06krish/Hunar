import { prisma } from '../../db/prisma.js';
import { generateAiDraft as generateAiDraftSuggestion } from '../../services/aiDraftMock.js';
import { assertProductOwnership, handleError, toNumber, uuidSchema } from './products.shared.js';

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
