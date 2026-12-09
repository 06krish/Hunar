import test from 'node:test'
import assert from 'node:assert/strict'
import { createOtpRequestPayload, createOtpVerifyPayload } from '../src/auth.js'

globalThis.window = {}

const {
  normalizeArtisan,
  selectCarouselArtisans,
  normalizeProduct,
  normalizeRegion,
  normalizeCart,
  normalizeOrder,
  normalizeArtisanOrderItem,
  apiRequest,
} = await import('../src/api.js')

test('normalizes an artisan profile from the existing API shape', () => {
  const result = normalizeArtisan({
    id: 'a1',
    slug: 'meera',
    display_name: 'Meera Devi',
    village_name: 'Ranti',
    profile_photo_url: 'https://example.test/meera.jpg',
    verification_status: 'verified',
    crafts: { name: 'Madhubani painting' },
    regions: { name: 'Mithila', state: 'Bihar' },
  })

  assert.equal(result.name, 'Meera Devi')
  assert.equal(result.craft, 'Madhubani painting')
  assert.equal(result.region, 'Mithila')
  assert.equal(result.verified, true)
})

test('keeps editorial carousel slides until at least two valid backend artisans are available', () => {
  const fallback = selectCarouselArtisans([])
  assert.equal(fallback.length, 4)
  assert.ok(fallback.every(artisan => artisan.isVisualFallback))
  assert.ok(fallback.every(artisan => artisan.cover))

  const insufficient = selectCarouselArtisans([{
    id: 'a1',
    display_name: 'Incomplete profile',
  }])
  assert.equal(insufficient.length, 4)
  assert.ok(insufficient.every(artisan => artisan.isVisualFallback))

  const backendArtisans = selectCarouselArtisans([
    {
      id: 'a2',
      slug: 'maker-one',
      display_name: 'Maker One',
      crafts: { name: 'Blue pottery' },
    },
    {
      id: 'a3',
      slug: 'maker-two',
      display_name: 'Maker Two',
      regions: { name: 'Rajasthan' },
    },
  ])
  assert.deepEqual(backendArtisans.map(artisan => artisan.name), ['Maker One', 'Maker Two'])
  assert.ok(backendArtisans.every(artisan => !artisan.isVisualFallback))
})

test('normalizes product and cart data without fabricated values', () => {
  const product = normalizeProduct({
    id: 'p1',
    title: 'Sun & Earth',
    description: 'A handmade work',
    price_inr: '4200.50',
    product_images: [{ public_url: 'https://example.test/p1.jpg' }],
  }, { id: 'a1', slug: 'meera', name: 'Meera Devi', craft: 'Madhubani', region: 'Bihar' })

  assert.equal(product.price, 4200.5)
  assert.deepEqual(product.images, ['https://example.test/p1.jpg'])

  const cart = normalizeCart({
    subtotal_inr: '8401',
    items: [{
      id: 'c1',
      product_id: 'p1',
      quantity: 2,
      line_total_inr: '8401',
      product: { title: 'Sun & Earth', price_inr: '4200.50', primary_image: '' },
    }],
  })
  assert.equal(cart.subtotal, 8401)
  assert.equal(cart.items[0].quantity, 2)
})

test('normalizes orders and artisan order items from backend responses', () => {
  const order = normalizeOrder({
    id: 'o1',
    status: 'paid',
    total_inr: '8401',
    created_at: '2026-12-07T00:00:00.000Z',
    order_items: [{
      id: 'oi1',
      product_id: 'p1',
      quantity: 2,
      unit_price_inr: '4200.50',
      product: { title: 'Sun & Earth', primary_image: '' },
    }],
  })
  assert.equal(order.total, 8401)
  assert.equal(order.items[0].productId, 'p1')

  const artisanItem = normalizeArtisanOrderItem({
    id: 'oi1',
    product_id: 'p1',
    quantity: 2,
    unit_price_inr: '4200.50',
    products: { title: 'Sun & Earth' },
    orders: { id: 'o1', status: 'paid', created_at: '2026-12-07T00:00:00.000Z' },
  })
  assert.equal(artisanItem.orderStatus, 'paid')
  assert.equal(artisanItem.title, 'Sun & Earth')
})

test('keeps existing craft imagery when backend profiles and products omit photos', () => {
  const artisan = normalizeArtisan({
    id: 'a2',
    slug: 'potter',
    display_name: 'Potter',
    crafts: { name: 'Blue Pottery' },
    regions: { name: 'Jaipur', state: 'Rajasthan' },
  })
  const product = normalizeProduct({
    id: 'p2',
    title: 'Handcrafted Blue Pottery Bowl',
    category: 'Home Decor',
    price_inr: '1800',
    product_images: [],
  }, artisan)
  const region = normalizeRegion({ id: 'r1', name: 'Jaipur', state: 'Rajasthan' })

  assert.ok(artisan.portrait)
  assert.ok(artisan.cover)
  assert.ok(product.image)
  assert.ok(product.images[0])
  assert.ok(region.image)
  assert.deepEqual(region.position, [26.9124, 75.7873])
})

test('uses product provenance ahead of the artisan home region and leaves unknown map points unset', () => {
  const product = normalizeProduct({
    id: 'p3',
    title: 'Handcrafted Madhubani Painting Piece',
    description: 'Made in Madhubani, Bihar.',
    category: 'Wall Art',
    price_inr: '1900',
    product_images: [],
  }, { id: 'a3', slug: 'artisan', craft: 'Ajrakh block print', region: 'Kutch' })
  const region = normalizeRegion({ id: 'r2', name: 'Kutch', state: 'Gujarat' })

  assert.equal(product.craft, 'Madhubani painting')
  assert.equal(product.region, 'Bihar')
  assert.ok(product.image)
  assert.equal(region.position, null)
  assert.ok(region.image)
})

test('builds OTP verification requests for login and signup from user input', () => {
  assert.deepEqual(createOtpRequestPayload('  USER@example.test '), {
    email: 'user@example.test',
  })

  const login = createOtpVerifyPayload({
    mode: 'login',
    email: '  BUYER@example.test ',
    code: ' 654321 ',
    fullName: '',
    role: 'artisan',
  })
  assert.deepEqual(login, { email: 'buyer@example.test', code: '654321' })

  const signup = createOtpVerifyPayload({
    mode: 'signup',
    email: ' MAKER@example.test ',
    code: '654321',
    fullName: '  Maker Name ',
    role: 'artisan',
  })
  assert.deepEqual(signup, {
    email: 'maker@example.test',
    code: '654321',
    full_name: 'Maker Name',
    role: 'artisan',
  })
})

test('retries a protected request once after refreshing the auth cookies', async () => {
  const originalFetch = globalThis.fetch
  const requests = []
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options })
    if (requests.length === 1) return new Response('{"error":"Expired"}', { status: 401 })
    if (requests.length === 2) return new Response('{"message":"Token refreshed"}', { status: 200 })
    return new Response('{"orders":[]}', { status: 200 })
  }

  try {
    const result = await apiRequest('/orders')
    assert.deepEqual(result, { orders: [] })
    assert.equal(requests.length, 3)
    assert.match(requests[1].url, /\/auth\/refresh$/)
    assert.ok(requests.every(request => request.options.credentials === 'include'))
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('does not refresh the session while verifying an OTP', async () => {
  const originalFetch = globalThis.fetch
  let callCount = 0
  globalThis.fetch = async () => {
    callCount += 1
    return new Response('{"error":"Invalid OTP"}', { status: 400 })
  }

  try {
    await assert.rejects(apiRequest('/auth/otp/verify', {
      method: 'POST',
      body: JSON.stringify({ email: 'buyer@example.test', code: '654321' }),
    }), /Invalid OTP/)
    assert.equal(callCount, 1)
  } finally {
    globalThis.fetch = originalFetch
  }
})
