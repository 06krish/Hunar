import { AppError } from '../utils/appError.js';
import { logAudit } from '../utils/audit.js';
import { prisma } from '../db/prisma.js';
import { verifyTestPayment } from './paymentMock.js';

function paginated(value, fallback) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 ? number : fallback;
}

function priceInCents(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) {
    throw new AppError(409, 'INVALID_PRODUCT_PRICE', 'A cart product has an invalid price');
  }
  return Math.round(amount * 100);
}

function productSelection() {
  return {
    id: true,
    title: true,
    price_inr: true,
    status: true,
    artisan_id: true,
    product_images: {
      where: { is_spin_frame: false },
      orderBy: { display_order: 'asc' },
      take: 1,
      select: { public_url: true }
    }
  };
}

function withProductImage(product) {
  if (!product) return product;
  const { product_images: images = [], ...details } = product;
  return { ...details, primary_image_url: images[0]?.public_url ?? null };
}

function withOrderItemImages(order) {
  if (!order) return order;
  return {
    ...order,
    order_items: (order.order_items || []).map((item) => ({
      ...item,
      product: withProductImage(item.products)
    }))
  };
}

export async function checkout(buyerId, idempotencyKey, client = prisma) {
  if (!idempotencyKey || String(idempotencyKey).trim() === '') {
    throw new AppError(400, 'VALIDATION_ERROR', 'idempotency_key is required');
  }

  const existing = await client.orders.findFirst({
    where: { buyer_id: buyerId, idempotency_key: String(idempotencyKey) },
    include: {
      order_items: { include: { products: { include: { product_images: true } } } },
      payments: { orderBy: { created_at: 'desc' } }
    }
  });
  if (existing) return withOrderItemImages(existing);

  return client.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`${buyerId}:${idempotencyKey}`}))`;

    const retryExisting = await tx.orders.findFirst({
      where: { buyer_id: buyerId, idempotency_key: String(idempotencyKey) },
      include: {
        order_items: { include: { products: { include: { product_images: true } } } },
        payments: { orderBy: { created_at: 'desc' } }
      }
    });
    if (retryExisting) return withOrderItemImages(retryExisting);

    const cart = await tx.carts.findFirst({
      where: { buyer_id: buyerId },
      include: {
        cart_items: {
          include: {
            products: { select: productSelection() }
          }
        }
      }
    });
    const cartItems = cart?.cart_items || [];
    if (cartItems.length === 0) {
      throw new AppError(400, 'CART_EMPTY', 'Cart is empty');
    }

    for (const item of cartItems) {
      if (!item.products || item.products.status !== 'published') {
        throw new AppError(409, 'PRODUCT_UNAVAILABLE', 'One or more cart items are no longer published');
      }
      if (!Number.isInteger(item.quantity) || item.quantity < 1) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Cart item quantity is invalid');
      }
    }

    const totalCents = cartItems.reduce((sum, item) => {
      return sum + priceInCents(item.products.price_inr) * item.quantity;
    }, 0);
    const total = totalCents / 100;

    const order = await tx.orders.create({
      data: {
        buyer_id: buyerId,
        idempotency_key: String(idempotencyKey),
        status: 'pending_payment',
        total_inr: total
      }
    });

    await tx.order_items.createMany({
      data: cartItems.map((item) => ({
        order_id: order.id,
        product_id: item.product_id,
        artisan_id: item.products.artisan_id,
        quantity: item.quantity,
        unit_price_inr: priceInCents(item.products.price_inr) / 100
      }))
    });

    await tx.cart_items.deleteMany({ where: { cart_id: cart.id } });
    await logAudit(tx, {
      user_id: buyerId,
      action: 'order_created',
      entity_type: 'order',
      entity_id: order.id,
      details: { idempotency_key: String(idempotencyKey), total_inr: total }
    });

    return tx.orders.findUnique({
      where: { id: order.id },
      include: {
        order_items: { include: { products: { include: { product_images: true } } } },
        payments: { orderBy: { created_at: 'desc' } }
      }
    }).then(withOrderItemImages);
  });
}

export async function listBuyerOrders(buyerId, limitValue, offsetValue, client = prisma) {
  const limit = Math.min(paginated(limitValue, 20), 100);
  const offset = paginated(offsetValue, 0);
  const orders = await client.orders.findMany({
    where: { buyer_id: buyerId },
    orderBy: { created_at: 'desc' },
    take: limit,
    skip: offset,
    include: {
      order_items: {
        include: {
          products: {
            select: {
              id: true,
              title: true,
              product_images: {
                where: { is_spin_frame: false },
                orderBy: { display_order: 'asc' },
                take: 1,
                select: { public_url: true }
              }
            }
          }
        }
      },
      payments: { orderBy: { created_at: 'desc' }, take: 1 }
    }
  });
  return orders.map((order) => ({
    ...order,
    order_items: (order.order_items || []).map((item) => ({
      ...item,
      product: withProductImage(item.products)
    }))
  }));
}

export async function listArtisanOrders(userId, limitValue, offsetValue, client = prisma) {
  const profile = await client.artisan_profiles.findFirst({ where: { user_id: userId } });
  if (!profile) {
    throw new AppError(404, 'ARTISAN_PROFILE_NOT_FOUND', 'Artisan profile not found');
  }

  const limit = Math.min(paginated(limitValue, 20), 100);
  const offset = paginated(offsetValue, 0);
  return client.order_items.findMany({
    where: { artisan_id: profile.id },
    orderBy: { orders: { created_at: 'desc' } },
    take: limit,
    skip: offset,
    include: {
      orders: {
        select: { id: true, status: true, created_at: true, buyer_id: true }
      },
      products: {
        select: {
          id: true,
          title: true,
          product_images: {
            where: { is_spin_frame: false },
            orderBy: { display_order: 'asc' },
            take: 1,
            select: { public_url: true }
          }
        }
      }
    }
  });
}

export async function getOrderDetail(user, orderId, client = prisma) {
  const order = await client.orders.findUnique({
    where: { id: orderId },
    include: {
      order_items: { include: { products: { include: { product_images: true } } } },
      payments: { orderBy: { created_at: 'desc' } }
    }
  });
  if (!order) {
    throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
  }

  let allowed = order.buyer_id === user.id || user.role === 'admin';
  if (!allowed && user.role === 'artisan') {
    const profile = await client.artisan_profiles.findFirst({ where: { user_id: user.id } });
    if (profile) {
      allowed = await client.order_items.findFirst({
        where: { order_id: orderId, artisan_id: profile.id },
        select: { id: true }
      });
    }
  }
  if (!allowed) {
    throw new AppError(403, 'FORBIDDEN', 'You cannot view this order');
  }
  return withOrderItemImages(order);
}

export async function verifyPayment(
  buyerId,
  { orderId, gateway, gatewayPaymentId, outcome = 'succeeded' },
  client = prisma
) {
  if (!orderId) {
    throw new AppError(400, 'VALIDATION_ERROR', 'order_id is required');
  }
  const order = await client.orders.findUnique({ where: { id: orderId } });
  if (!order) {
    throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
  }
  if (order.buyer_id !== buyerId) {
    throw new AppError(403, 'FORBIDDEN', 'Order does not belong to you');
  }
  if (order.status !== 'pending_payment') {
    throw new AppError(409, 'ORDER_NOT_PAYABLE', 'Order is not pending payment');
  }

  let mock;
  try {
    mock = verifyTestPayment({ gateway, gatewayPaymentId, outcome });
  } catch (error) {
    throw new AppError(400, 'VALIDATION_ERROR', error.message);
  }

  const paymentStatus = outcome === 'succeeded' ? 'succeeded' : 'failed';
  const nextStatus = outcome === 'succeeded' ? 'paid' : 'payment_failed';

  return client.$transaction(async (tx) => {
    const payment = await tx.payments.create({
      data: {
        order_id: orderId,
        gateway,
        gateway_payment_id: gatewayPaymentId,
        amount_inr: order.total_inr,
        is_test_mode: true,
        status: paymentStatus,
        raw_payload: mock
      }
    });
    const updatedOrder = await tx.orders.update({
      where: { id: orderId },
      data: { status: nextStatus }
    });
    await logAudit(tx, {
      user_id: buyerId,
      action: 'test_payment_verified',
      entity_type: 'payment',
      entity_id: payment.id,
      details: { order_id: orderId, status: paymentStatus, is_test_mode: true }
    });
    return { payment, order: updatedOrder };
  });
}
