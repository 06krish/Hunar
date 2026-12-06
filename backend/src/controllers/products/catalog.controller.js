import { prisma } from '../../db/prisma.js';
import {
  handleError,
  listProductsQuerySchema,
  paginationQuerySchema,
  productDetailSelect,
  productListSelect,
  serializeProduct,
  toNumber,
  uuidSchema,
  validationErrorDetails,
} from './products.shared.js';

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
