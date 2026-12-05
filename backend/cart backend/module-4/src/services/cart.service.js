import { AppError } from '../utils/appError.js';
import { logAudit } from '../utils/audit.js';
import { prisma } from '../db/prisma.js';

const productSelection = {
  id: true,
  title: true,
  price_inr: true,
  status: true,
  product_images: {
    where: { is_spin_frame: false },
    orderBy: { display_order: 'asc' },
    take: 1,
    select: { public_url: true }
  }
};

function withPrimaryImage(product) {
  if (!product) return product;
  const { product_images: images = [], ...details } = product;
  return {
    ...details,
    primary_image_url: images[0]?.public_url ?? null
  };
}

function firstCartItem(cart, itemId) {
  return (cart?.cart_items || cart?.items || []).find((item) => item.id === itemId);
}

export async function getCart(buyerId, client = prisma) {
  const cart = await client.carts.findFirst({
    where: { buyer_id: buyerId },
    include: {
      cart_items: {
        include: {
          products: { select: productSelection }
        }
      }
    }
  });

  if (!cart) {
    return { items: [], subtotal_inr: 0 };
  }

  const items = (cart.cart_items || []).map((item) => ({
    id: item.id,
    product_id: item.product_id,
    quantity: item.quantity,
    product: withPrimaryImage(item.products)
  }));
  const subtotal = items.reduce((sum, item) => {
    return sum + Number(item.product?.price_inr || 0) * item.quantity;
  }, 0);

  return { items, subtotal_inr: subtotal };
}

export async function addCartItem(buyerId, productId, quantity, client = prisma) {
  if (!productId) {
    throw new AppError(400, 'VALIDATION_ERROR', 'product_id is required');
  }
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new AppError(400, 'VALIDATION_ERROR', 'quantity must be an integer >= 1');
  }

  const product = await client.products.findUnique({ where: { id: productId } });
  if (!product) {
    throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
  }
  if (product.status !== 'published') {
    throw new AppError(409, 'PRODUCT_UNAVAILABLE', 'Product is not published');
  }

  let cart = await client.carts.findFirst({ where: { buyer_id: buyerId } });
  if (!cart) {
    cart = await client.carts.create({ data: { buyer_id: buyerId } });
  }

  const existing = await client.cart_items.findFirst({
    where: { cart_id: cart.id, product_id: productId }
  });
  let item;
  if (existing) {
    item = await client.cart_items.update({
      where: { id: existing.id },
      data: { quantity: existing.quantity + quantity },
      include: { products: true }
    });
  } else {
    item = await client.cart_items.create({
      data: { cart_id: cart.id, product_id: productId, quantity },
      include: { products: true }
    });
  }

  await logAudit(client, {
    user_id: buyerId,
    action: 'cart_item_added',
    entity_type: 'cart_item',
    entity_id: item.id
  });
  return { ...item, product: item.products };
}

async function ownedCartItem(buyerId, itemId, client) {
  const cart = await client.carts.findFirst({
    where: { buyer_id: buyerId },
    include: { cart_items: true }
  });
  if (!cart) {
    throw new AppError(404, 'CART_NOT_FOUND', 'Cart not found');
  }
  const item = firstCartItem(cart, itemId);
  if (!item) {
    throw new AppError(404, 'CART_ITEM_NOT_FOUND', 'Cart item not found');
  }
  return item;
}

export async function updateCartItem(buyerId, itemId, quantity, client = prisma) {
  if (!Number.isInteger(quantity)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'quantity must be an integer');
  }
  await ownedCartItem(buyerId, itemId, client);
  if (quantity <= 0) {
    await client.cart_items.delete({ where: { id: itemId } });
    await logAudit(client, {
      user_id: buyerId,
      action: 'cart_item_removed',
      entity_type: 'cart_item',
      entity_id: itemId
    });
    return { deleted: true };
  }
  const item = await client.cart_items.update({
    where: { id: itemId },
    data: { quantity },
    include: { products: true }
  });
  await logAudit(client, {
    user_id: buyerId,
    action: 'cart_item_updated',
    entity_type: 'cart_item',
    entity_id: itemId
  });
  return { ...item, product: item.products };
}

export async function removeCartItem(buyerId, itemId, client = prisma) {
  await ownedCartItem(buyerId, itemId, client);
  await client.cart_items.delete({ where: { id: itemId } });
  await logAudit(client, {
    user_id: buyerId,
    action: 'cart_item_removed',
    entity_type: 'cart_item',
    entity_id: itemId
  });
  return { deleted: true };
}

export async function clearCart(buyerId, client = prisma) {
  const cart = await client.carts.findFirst({ where: { buyer_id: buyerId } });
  if (!cart) {
    return { deleted_count: 0 };
  }
  const result = await client.cart_items.deleteMany({ where: { cart_id: cart.id } });
  await logAudit(client, {
    user_id: buyerId,
    action: 'cart_cleared',
    entity_type: 'cart',
    entity_id: cart.id
  });
  return { deleted_count: result.count || 0 };
}
