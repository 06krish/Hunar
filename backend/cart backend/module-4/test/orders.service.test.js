import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkout,
  getOrderDetail,
  listBuyerOrders,
  listArtisanOrders,
  verifyPayment
} from '../src/services/orders.service.js';

function orderClient() {
  let existingOrder = null;
  let currentOrder = null;
  const cartItems = [{
    id: 'ci-1',
    cart_id: 'cart-1',
    product_id: 'prod-1',
    quantity: 2,
    products: {
      id: 'prod-1',
      title: 'Handmade Pot',
      price_inr: 175,
      status: 'published',
      artisan_id: 'artisan-profile-1',
      product_images: []
    }
  }];
  const tx = {
    $queryRaw: async () => [],
    orders: {
      findFirst: async () => existingOrder,
      findUnique: async () => currentOrder,
      create: async ({ data }) => {
        currentOrder = { id: 'order-1', created_at: new Date(), payments: [], order_items: [], ...data };
        existingOrder = currentOrder;
        return currentOrder;
      },
      update: async ({ data }) => {
        Object.assign(currentOrder, data);
        return currentOrder;
      },
      findMany: async () => [currentOrder].filter(Boolean)
    },
    carts: {
      findFirst: async () => ({ id: 'cart-1', cart_items: [...cartItems] })
    },
    cart_items: {
      deleteMany: async () => {
        cartItems.length = 0;
        return { count: 1 };
      }
    },
    order_items: {
      createMany: async ({ data }) => {
        currentOrder.order_items = data.map((item, index) => ({
          id: `oi-${index + 1}`,
          ...item
        }));
        return { count: data.length };
      },
      findMany: async ({ where }) => [{
        id: 'oi-1',
        artisan_id: where.artisan_id,
        orders: { id: 'order-1', status: 'paid', created_at: new Date() },
        products: { id: 'prod-1', title: 'Pot' }
      }],
      findFirst: async ({ where }) => (
        where.artisan_id === 'artisan-profile-1' && currentOrder
          ? { id: 'oi-1' }
          : null
      )
    },
    payments: {
      create: async ({ data }) => ({ id: 'pay-1', created_at: new Date(), ...data })
    },
    audit_log: { create: async () => ({ id: 'audit-1' }) }
  };

  return {
    get existingOrder() { return existingOrder; },
    get cartItems() { return cartItems; },
    orders: {
      findFirst: async () => existingOrder,
      findUnique: async () => currentOrder,
      findMany: async () => [currentOrder].filter(Boolean)
    },
    carts: tx.carts,
    cart_items: tx.cart_items,
    order_items: tx.order_items,
    artisan_profiles: {
      findFirst: async ({ where }) => (
        where.user_id === 'artisan-1'
          ? { id: 'artisan-profile-1', user_id: 'artisan-1' }
          : null
      )
    },
    $transaction: async (callback) => callback(tx)
  };
}

test('checkout uses database price and is idempotent', async () => {
  const client = orderClient();
  const first = await checkout('buyer-1', 'idem-1', client);
  assert.equal(first.total_inr, 350);
  assert.equal(first.status, 'pending_payment');
  assert.equal(client.cartItems.length, 0);

  const second = await checkout('buyer-1', 'idem-1', client);
  assert.equal(second.id, 'order-1');
  assert.equal(second.total_inr, 350);
  await assert.rejects(checkout('buyer-1', '', client), /required/i);
});

test('checkout rejects empty carts', async () => {
  const client = orderClient();
  client.cartItems.length = 0;
  await assert.rejects(checkout('buyer-1', 'idem-empty', client), /empty/i);
});

test('buyer and artisan order lists enforce profile and buyer filters', async () => {
  const client = orderClient();
  await checkout('buyer-1', 'idem-list', client);
  const buyerOrders = await listBuyerOrders('buyer-1', '10', '0', client);
  assert.equal(buyerOrders.length, 1);

  const artisanItems = await listArtisanOrders('artisan-1', '10', '0', client);
  assert.equal(artisanItems[0].artisan_id, 'artisan-profile-1');
  await assert.rejects(
    listArtisanOrders('not-artisan', '10', '0', client),
    /profile not found/i
  );
});

test('order detail ownership allows buyer and artisan but rejects unrelated user', async () => {
  const client = orderClient();
  await checkout('buyer-1', 'idem-detail', client);
  const buyerOrder = await getOrderDetail({ id: 'buyer-1', role: 'buyer' }, 'order-1', client);
  assert.equal(buyerOrder.id, 'order-1');

  const artisanOrder = await getOrderDetail(
    { id: 'artisan-1', role: 'artisan' },
    'order-1',
    client
  );
  assert.equal(artisanOrder.id, 'order-1');
  await assert.rejects(
    getOrderDetail({ id: 'stranger', role: 'buyer' }, 'order-1', client),
    /cannot view/i
  );
});

test('test payment is forced test mode and updates paid status', async () => {
  const client = orderClient();
  await checkout('buyer-1', 'idem-pay', client);
  const result = await verifyPayment('buyer-1', {
    orderId: 'order-1',
    gateway: 'mock_razorpay',
    gatewayPaymentId: 'pay-test-1',
    outcome: 'succeeded',
    is_test_mode: false
  }, client);

  assert.equal(result.payment.is_test_mode, true);
  assert.equal(result.payment.amount_inr, 350);
  assert.equal(result.order.status, 'paid');
});
