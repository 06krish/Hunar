import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getCart,
  addCartItem,
  updateCartItem,
  removeCartItem,
  clearCart
} from '../src/services/cart.service.js';

function cartClient() {
  let cart = { id: 'cart-1', buyer_id: 'buyer-1', cart_items: [] };
  let nextItemId = 1;
  return {
    cart,
    carts: {
      findFirst: async ({ where }) => {
        if (where?.buyer_id && cart.buyer_id !== where.buyer_id) return null;
        return cart.cart_items ? cart : null;
      },
      create: async ({ data }) => {
        cart = { id: 'cart-1', buyer_id: data.buyer_id, cart_items: [] };
        return cart;
      }
    },
    products: {
      findUnique: async ({ where }) => where.id === 'bad'
        ? null
        : where.id === 'draft'
          ? { id: 'draft', title: 'Draft', price_inr: 100, status: 'draft' }
          : { id: 'prod-1', title: 'Pot', price_inr: 250, status: 'published' }
    },
    cart_items: {
      findFirst: async ({ where }) => cart.cart_items.find((item) =>
        item.cart_id === where.cart_id && item.product_id === where.product_id
      ) || null,
      create: async ({ data }) => {
        const item = { id: `item-${nextItemId++}`, ...data, products: {
          id: data.product_id, title: 'Pot', price_inr: 250, status: 'published',
          product_images: []
        }};
        cart.cart_items.push(item);
        return item;
      },
      update: async ({ where, data }) => {
        const item = cart.cart_items.find((entry) => entry.id === where.id);
        if (!item) throw new Error('missing item');
        Object.assign(item, data);
        return item;
      },
      delete: async ({ where }) => {
        cart.cart_items = cart.cart_items.filter((item) => item.id !== where.id);
        return {};
      },
      deleteMany: async ({ where }) => {
        const before = cart.cart_items.length;
        cart.cart_items = cart.cart_items.filter((item) => item.cart_id !== where.cart_id);
        return { count: before };
      }
    },
    audit_log: { create: async () => ({ id: 'audit-1' }) }
  };
}

test('empty cart and server-calculated subtotal', async () => {
  const client = cartClient();
  client.carts.findFirst = async () => null;
  assert.deepEqual(await getCart('buyer-1', client), { items: [], subtotal_inr: 0 });

  client.carts.findFirst = async () => ({
    id: 'cart-1',
    cart_items: [
    { id: 'i1', product_id: 'p1', quantity: 2, products: { price_inr: 125 } },
    { id: 'i2', product_id: 'p2', quantity: 1, products: { price_inr: 300 } }
    ]
  });
  assert.equal((await getCart('buyer-1', client)).subtotal_inr, 550);
});

test('cart rejects bad and unpublished products and increments existing quantity', async () => {
  const client = cartClient();
  await assert.rejects(addCartItem('buyer-1', 'bad', 1, client), /not found/i);
  await assert.rejects(addCartItem('buyer-1', 'draft', 1, client), /not published/i);

  await addCartItem('buyer-1', 'prod-1', 1, client);
  await addCartItem('buyer-1', 'prod-1', 2, client);
  assert.equal(client.cart.cart_items[0].quantity, 3);
});

test('cart updates, removes, and clears only owned items', async () => {
  const client = cartClient();
  await addCartItem('buyer-1', 'prod-1', 2, client);
  const itemId = client.cart.cart_items[0].id;

  await updateCartItem('buyer-1', itemId, 4, client);
  assert.equal(client.cart.cart_items[0].quantity, 4);
  await updateCartItem('buyer-1', itemId, 0, client);
  assert.equal(client.cart.cart_items.length, 0);

  await addCartItem('buyer-1', 'prod-1', 1, client);
  const clear = await clearCart('buyer-1', client);
  assert.equal(clear.deleted_count, 1);
  await assert.rejects(removeCartItem('buyer-1', 'missing', client), /not found/i);
});
