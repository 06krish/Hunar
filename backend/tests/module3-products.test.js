import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import http from 'node:http';
import { Duplex } from 'node:stream';
import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import sharp from 'sharp';

// Configure safe test environment variables before importing app modules
process.env.NODE_ENV = 'test';
process.env.USE_MOCK_OTP = 'true';
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://postgres:postgres@127.0.0.1:5432/hunar_test';
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210';
process.env.SUPABASE_PRIVATE_BUCKET = 'test-private-bucket';
process.env.SUPABASE_PUBLIC_BUCKET = 'test-public-bucket';

const { prisma } = await import('../src/db/prisma.js');
const { default: apiRoutes } = await import('../src/routes/index.js');
const { signAccessToken } = await import('../src/utils/token.js');
const {
  computeSha256,
  validateImageBuffer,
  compressImageToWebp,
  uploadProductImage,
} = await import('../src/services/mediaService.js');
const { generateAiDraft } = await import('../src/services/aiDraftMock.js');

async function createSamplePngBuffer(color = { r: 200, g: 80, b: 40 }) {
  return sharp({
    create: {
      width: 240,
      height: 180,
      channels: 3,
      background: color,
    },
  })
    .png()
    .toBuffer();
}

function signToken(user) {
  return signAccessToken(user);
}

function inject(app, { method = 'GET', path, headers = {}, json, multipart } = {}) {
  return new Promise((resolve, reject) => {
    let rawBody = Buffer.alloc(0);
    const reqHeaders = {};
    for (const [k, v] of Object.entries(headers)) {
      reqHeaders[k.toLowerCase()] = v;
    }

    if (json !== undefined) {
      rawBody = Buffer.from(JSON.stringify(json));
      reqHeaders['content-type'] = 'application/json';
      reqHeaders['content-length'] = String(rawBody.length);
    } else if (multipart) {
      const boundary = `----HunarBoundary${randomUUID().replace(/-/g, '')}`;
      const headerPart = Buffer.from(
        `--${boundary}\r\n` +
          `Content-Disposition: form-data; name="${multipart.fieldName}"; filename="${multipart.filename}"\r\n` +
          `Content-Type: ${multipart.contentType}\r\n\r\n`,
      );
      const footerPart = Buffer.from(`\r\n--${boundary}--\r\n`);
      rawBody = Buffer.concat([headerPart, multipart.buffer, footerPart]);
      reqHeaders['content-type'] = `multipart/form-data; boundary=${boundary}`;
      reqHeaders['content-length'] = String(rawBody.length);
    }

    const socket = new Duplex({
      read() {},
      write(_chunk, _enc, cb) {
        cb();
      },
    });

    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = path;
    req.headers = reqHeaders;
    req.push(rawBody);
    req.push(null);

    const res = new http.ServerResponse(req);
    const chunks = [];
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);

    res.write = (chunk, encoding, cb) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      return origWrite(chunk, encoding, cb);
    };

    res.end = (chunk, encoding, cb) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      const result = origEnd(chunk, encoding, cb);
      const text = Buffer.concat(chunks).toString('utf8');
      let body = null;
      if (text) {
        try {
          body = JSON.parse(text);
        } catch {
          body = text;
        }
      }
      resolve({ status: res.statusCode, body, headers: res.getHeaders() });
      return result;
    };

    app.handle(req, res, (err) => {
      if (err) reject(err);
    });
  });
}

test('mediaService: SHA-256 hashing, image validation, WebP compression, and Supabase rollback', async () => {
  const pngBuffer = await createSamplePngBuffer();
  const expectedHash = createHash('sha256').update(pngBuffer).digest('hex');

  assert.equal(computeSha256(pngBuffer), expectedHash);

  const meta = await validateImageBuffer(pngBuffer, 'image/png');
  assert.equal(meta.format, 'png');
  assert.equal(meta.width, 240);

  await assert.rejects(
    () => validateImageBuffer(Buffer.from('not-an-image-payload'), 'image/jpeg'),
    /Invalid or corrupted image file/,
  );

  const webpBuffer = await compressImageToWebp(pngBuffer);
  const webpMeta = await sharp(webpBuffer).metadata();
  assert.equal(webpMeta.format, 'webp');

  // Mock Supabase client for upload + public URL
  const uploadedObjects = [];
  const removedObjects = [];
  const mockSupabase = {
    storage: {
      from(bucket) {
        return {
          async upload(key, buf, opts) {
            uploadedObjects.push({ bucket, key, size: buf.length, opts });
            return { data: { path: key }, error: null };
          },
          getPublicUrl(key) {
            return { data: { publicUrl: `https://cdn.example.com/${bucket}/${key}` } };
          },
          async remove(keys) {
            removedObjects.push({ bucket, keys });
            return { data: keys, error: null };
          },
        };
      },
    },
  };

  const productId = randomUUID();
  const uploadResult = await uploadProductImage({
    productId,
    fileBuffer: pngBuffer,
    mimeType: 'image/png',
    supabaseClient: mockSupabase,
  });

  assert.equal(uploadResult.sha256Hash, expectedHash);
  assert.ok(uploadResult.originalPrivateKey.startsWith(`products/${productId}/`));
  assert.ok(uploadResult.publicUrl.includes('test-public-bucket'));
  assert.equal(uploadedObjects[0].bucket, 'test-private-bucket');
  assert.equal(uploadedObjects[0].size, pngBuffer.length);
  assert.equal(uploadedObjects[1].bucket, 'test-public-bucket');

  // Verify rollback deletes private original when public upload fails
  const failingPublicSupabase = {
    storage: {
      from(bucket) {
        return {
          async upload(key) {
            if (bucket === 'test-public-bucket') {
              return { data: null, error: { message: 'public bucket down' } };
            }
            return { data: { path: key }, error: null };
          },
          async remove(keys) {
            removedObjects.push({ bucket, keys });
            return { data: keys, error: null };
          },
        };
      },
    },
  };

  await assert.rejects(
    () =>
      uploadProductImage({
        productId,
        fileBuffer: pngBuffer,
        mimeType: 'image/png',
        supabaseClient: failingPublicSupabase,
      }),
    /Failed to upload compressed image/,
  );
  assert.ok(
    removedObjects.some((entry) => entry.bucket === 'test-private-bucket' && entry.keys.length === 1),
    'private original should be cleaned up when public upload fails',
  );
});

test('aiDraftMock: generates distinct dynamic drafts from craft, region, and product data', () => {
  const ajrakhDraft = generateAiDraft({
    product: { id: randomUUID(), title: 'Indigo Stole', description: '', category: null, price_inr: 1200 },
    craft: { name: 'Ajrakh Block Print', slug: 'ajrakh-block-print', description: 'Resist-dyed natural indigo printing' },
    region: { name: 'Kutch', state: 'Gujarat' },
    artisanProfile: { display_name: 'Rameshbhai Khatri', village_name: 'Ajrakhpur' },
    existingTags: ['natural-dye'],
    imageCount: 2,
  });

  const potteryDraft = generateAiDraft({
    product: { id: randomUUID(), title: 'Cobalt Flower Vase', description: '', category: null, price_inr: 850 },
    craft: { name: 'Blue Pottery', slug: 'blue-pottery', description: 'Quartz-based glazed ceramic pottery' },
    region: { name: 'Jaipur', state: 'Rajasthan' },
    artisanProfile: { display_name: 'Meena Kumari', village_name: 'Sanganer' },
    existingTags: [],
    imageCount: 1,
  });

  assert.notEqual(ajrakhDraft.title, potteryDraft.title);
  assert.notEqual(ajrakhDraft.description, potteryDraft.description);
  assert.equal(ajrakhDraft.category, 'Apparel');
  assert.equal(potteryDraft.category, 'Home Decor');
  assert.ok(ajrakhDraft.tags.includes('natural-dye'));
  assert.ok(ajrakhDraft.tags.includes('kutch'));
  assert.ok(potteryDraft.tags.includes('jaipur'));
});

test('HTTP endpoints: Module 3 discovery, detail, creation, fair-price, tags, ownership, and publish', async () => {
  // In-memory store simulating seeded database tables
  const regionKutch = { id: randomUUID(), name: 'Kutch', state: 'Gujarat', geojson_code: 'IN-GJ-KUT' };
  const regionJaipur = { id: randomUUID(), name: 'Jaipur', state: 'Rajasthan', geojson_code: 'IN-RJ-JAI' };

  const craftAjrakh = {
    id: randomUUID(),
    name: 'Ajrakh Block Print',
    slug: 'ajrakh-block-print',
    description: 'Traditional resist-dyed natural indigo block printing.',
    region_id: regionKutch.id,
    regions: regionKutch,
  };
  const craftPottery = {
    id: randomUUID(),
    name: 'Blue Pottery',
    slug: 'blue-pottery',
    description: 'Quartz-based glazed ceramic pottery.',
    region_id: regionJaipur.id,
    regions: regionJaipur,
  };

  const artisanUser = { id: randomUUID(), email: 'artisan@test.local', role: 'artisan', full_name: 'Rameshbhai', is_active: true };
  const otherArtisanUser = { id: randomUUID(), email: 'other@test.local', role: 'artisan', full_name: 'Other Artisan', is_active: true };
  const buyerUser = { id: randomUUID(), email: 'buyer@test.local', role: 'buyer', full_name: 'Buyer', is_active: true };
  const adminUser = { id: randomUUID(), email: 'admin@test.local', role: 'admin', full_name: 'Admin', is_active: true };

  const artisanProfile = {
    id: randomUUID(),
    user_id: artisanUser.id,
    craft_id: craftAjrakh.id,
    region_id: regionKutch.id,
    display_name: 'Rameshbhai Khatri',
    slug: 'rameshbhai-khatri',
    village_name: 'Ajrakhpur',
    verification_status: 'verified',
    regions: regionKutch,
    crafts: craftAjrakh,
    artisan_groups: null,
  };
  const otherArtisanProfile = {
    id: randomUUID(),
    user_id: otherArtisanUser.id,
    craft_id: craftPottery.id,
    region_id: regionJaipur.id,
    display_name: 'Other Maker',
    slug: 'other-maker',
    village_name: 'Sanganer',
    verification_status: 'unverified',
    regions: regionJaipur,
    crafts: craftPottery,
    artisan_groups: null,
  };

  const usersById = new Map([artisanUser, otherArtisanUser, buyerUser, adminUser].map((u) => [u.id, u]));
  const profiles = [artisanProfile, otherArtisanProfile];
  const crafts = [craftAjrakh, craftPottery];
  const priceRefs = [
    { id: randomUUID(), craft_id: craftAjrakh.id, category: 'Textiles', min_price: '1000.00', median_price: '1500.00', max_price: '2500.00' },
  ];
  const tagsTable = [];
  const productTagsTable = [];
  const productImagesTable = [];
  const productsTable = Array.from({ length: 15 }, (_, idx) => {
    const isEven = idx % 2 === 0;
    return {
      id: `00000000-0000-4000-8000-${String(15 - idx).padStart(12, '0')}`,
      artisan_id: isEven ? artisanProfile.id : otherArtisanProfile.id,
      craft_id: isEven ? craftAjrakh.id : craftPottery.id,
      title: `Seeded Product #${idx + 1}`,
      description: isEven ? 'Natural indigo Ajrakh textile' : 'Glazed ceramic vase',
      category: isEven ? 'Textiles' : 'Home Decor',
      price_inr: String(900 + idx * 100),
      fair_price_min: '800.00',
      fair_price_max: '2000.00',
      underprice_warned: false,
      status: 'published',
      is_ai_generated: false,
      approved_by_id: adminUser.id,
      approved_at: new Date(Date.UTC(2026, 0, 1, 0, 0, 15 - idx)),
      created_at: new Date(Date.UTC(2026, 0, 1, 0, 0, 15 - idx)),
    };
  });

  // Add one seeded image with private key to verify it is NEVER leaked
  productImagesTable.push({
    id: randomUUID(),
    product_id: productsTable[0].id,
    original_private_key: 'SECRET/PRIVATE/KEY.png',
    sha256_hash: 'a'.repeat(64),
    public_url: 'https://cdn.example.com/public/img0.webp',
    blurhash: 'LEHV6nWB2yk8',
    is_spin_frame: false,
    display_order: 0,
    created_at: new Date(),
  });

  function enrichProduct(row) {
    if (!row) return null;
    const artisan = profiles.find((p) => p.id === row.artisan_id) || null;
    const craft = crafts.find((c) => c.id === row.craft_id) || null;
    const images = productImagesTable
      .filter((img) => img.product_id === row.id)
      .sort((a, b) => a.display_order - b.display_order)
      .map(({ original_private_key: _secret, ...rest }) => rest);
    const pTags = productTagsTable
      .filter((pt) => pt.product_id === row.id)
      .map((pt) => ({
        product_id: pt.product_id,
        tag_id: pt.tag_id,
        tags: tagsTable.find((t) => t.id === pt.tag_id),
      }));

    return {
      ...row,
      product_images: images,
      crafts: craft,
      product_tags: pTags,
      artisan_profiles: artisan,
      _count: { product_images: images.length },
    };
  }

  function matchWhere(row, where = {}) {
    if (where.status && row.status !== where.status) return false;
    if (where.artisan_id && row.artisan_id !== where.artisan_id) return false;
    if (where.craft_id && row.craft_id !== where.craft_id) return false;
    if (where.category?.equals && row.category?.toLowerCase() !== where.category.equals.toLowerCase()) return false;
    if (where.artisan_profiles?.region_id) {
      const artisan = profiles.find((p) => p.id === row.artisan_id);
      if (artisan?.region_id !== where.artisan_profiles.region_id) return false;
    }
    if (where.OR) {
      const matched = where.OR.some((clause) => {
        if (clause.title?.contains) {
          return row.title?.toLowerCase().includes(clause.title.contains.toLowerCase());
        }
        if (clause.description?.contains) {
          return row.description?.toLowerCase().includes(clause.description.contains.toLowerCase());
        }
        return false;
      });
      if (!matched) return false;
    }
    if (where.price_inr) {
      const price = Number(row.price_inr);
      if (where.price_inr.gte !== undefined && price < Number(where.price_inr.gte)) return false;
      if (where.price_inr.lte !== undefined && price > Number(where.price_inr.lte)) return false;
    }
    return true;
  }

  // Stub Prisma methods for test isolation
  const mockDb = {
    users: {
      findUnique: async ({ where }) => usersById.get(where.id) || null,
    },
    artisan_profiles: {
      findUnique: async ({ where }) =>
        profiles.find((p) => (where.user_id ? p.user_id === where.user_id : p.id === where.id)) || null,
    },
    crafts: {
      findUnique: async ({ where }) => crafts.find((c) => c.id === where.id) || null,
    },
    price_references: {
      findMany: async ({ where }) =>
        priceRefs.filter((r) => {
          if (where.craft_id && r.craft_id !== where.craft_id) return false;
          if (where.category?.equals && r.category.toLowerCase() !== where.category.equals.toLowerCase()) return false;
          return true;
        }),
    },
    tags: {
      findFirst: async ({ where }) =>
        tagsTable.find((t) => t.name.toLowerCase() === where.name.equals.toLowerCase()) || null,
      upsert: async ({ where, create }) => {
        const existing = tagsTable.find((t) => t.name === where.name);
        if (existing) return existing;
        const created = { id: randomUUID(), name: create.name };
        tagsTable.push(created);
        return created;
      },
    },
    product_tags: {
      deleteMany: async ({ where }) => {
        for (let i = productTagsTable.length - 1; i >= 0; i -= 1) {
          if (productTagsTable[i].product_id === where.product_id) {
            productTagsTable.splice(i, 1);
          }
        }
      },
      createMany: async ({ data }) => {
        for (const item of data) {
          if (!productTagsTable.some((pt) => pt.product_id === item.product_id && pt.tag_id === item.tag_id)) {
            productTagsTable.push(item);
          }
        }
      },
    },
    product_images: {
      aggregate: async ({ where }) => {
        const orders = productImagesTable
          .filter((img) => img.product_id === where.product_id)
          .map((img) => img.display_order);
        return { _max: { display_order: orders.length ? Math.max(...orders) : null } };
      },
      create: async ({ data }) => {
        const created = { id: randomUUID(), blurhash: null, created_at: new Date(), ...data };
        productImagesTable.push(created);
        const { original_private_key: _secret, ...publicPart } = created;
        return publicPart;
      },
    },
    products: {
      findMany: async ({ where, take = 12, skip = 0 }) => {
        const filtered = productsTable
          .filter((r) => matchWhere(r, where))
          .sort((a, b) => {
            const timeDiff = b.created_at.getTime() - a.created_at.getTime();
            if (timeDiff !== 0) return timeDiff;
            return b.id.localeCompare(a.id);
          });
        return filtered.slice(skip, skip + take).map(enrichProduct);
      },
      count: async ({ where }) => productsTable.filter((r) => matchWhere(r, where)).length,
      findUnique: async ({ where }) => enrichProduct(productsTable.find((r) => r.id === where.id)),
      create: async ({ data }) => {
        const created = {
          id: randomUUID(),
          approved_by_id: null,
          approved_at: null,
          created_at: new Date(),
          ...data,
        };
        productsTable.push(created);
        return created;
      },
      update: async ({ where, data }) => {
        const idx = productsTable.findIndex((r) => r.id === where.id);
        productsTable[idx] = { ...productsTable[idx], ...data };
        return enrichProduct(productsTable[idx]);
      },
    },
    audit_log: {
      create: async () => ({}),
    },
  };

  Object.assign(prisma, mockDb);
  prisma.$transaction = async (fn) => fn(mockDb);

  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/v1', apiRoutes);

  // 1. Pagination & stable sorting
  const page1Res = await inject(app, { path: '/api/v1/products?limit=12&offset=0' });
  assert.equal(page1Res.status, 200);
  const page1 = page1Res.body;
  const page2Res = await inject(app, { path: '/api/v1/products?limit=12&offset=12' });
  const page2 = page2Res.body;
  assert.equal(page1.total, 15);
  assert.equal(page1.items.length, 12);
  assert.equal(page2.items.length, 3);
  const ids1 = new Set(page1.items.map((p) => p.id));
  assert.ok(page2.items.every((p) => !ids1.has(p.id)), 'pagination must not duplicate items');

  // Verify private storage key is never exposed
  assert.equal(page1.items[0].product_images[0].original_private_key, undefined);
  assert.equal(JSON.stringify(page1).includes('SECRET/PRIVATE/KEY.png'), false);

  // Reject limit > 50, while empty limit/offset fall back to defaults
  const badLimit = await inject(app, { path: '/api/v1/products?limit=51' });
  assert.equal(badLimit.status, 400);

  const blankPagination = await inject(app, { path: '/api/v1/products?limit=&offset=' });
  assert.equal(blankPagination.status, 200);
  assert.equal(blankPagination.body.limit, 12);
  assert.equal(blankPagination.body.offset, 0);

  // 2. Filtering (search, category, craft_id, region_id, min/max price)
  const filteredRes = await inject(app, {
    path: `/api/v1/products?search=indigo&category=Textiles&region_id=${regionKutch.id}&min_price=1000&max_price=1500`,
  });
  const filtered = filteredRes.body;
  assert.ok(filtered.items.length > 0);
  assert.ok(filtered.items.every((p) => p.price_inr >= 1000 && p.price_inr <= 1500));

  // 3. Create draft product with fair-price underprice warning & tag deduplication
  const artisanToken = signToken(artisanUser);
  const otherArtisanToken = signToken(otherArtisanUser);
  const buyerToken = signToken(buyerUser);
  const adminToken = signToken(adminUser);

  const createRes = await inject(app, {
    method: 'POST',
    path: '/api/v1/products',
    headers: { Authorization: `Bearer ${artisanToken}` },
    json: {
      title: 'Indigo Ajrakh Dupatta',
      description: 'Hand-printed cotton dupatta',
      category: 'Textiles',
      craft_id: craftAjrakh.id,
      artisan_id: otherArtisanProfile.id, // must be ignored!
      price_inr: 750,
      tags: ['Indigo', 'indigo', 'Handmade '],
    },
  });
  assert.equal(createRes.status, 201);
  const createdBody = createRes.body;
  const draftId = createdBody.product.id;
  assert.equal(createdBody.product.status, 'draft');
  assert.equal(createdBody.product.artisan_id, artisanProfile.id);
  assert.equal(createdBody.product.fair_price_min, 1000);
  assert.equal(createdBody.product.fair_price_max, 2500);
  assert.equal(createdBody.product.underprice_warned, true);
  assert.equal(createdBody.product.product_tags.length, 2); // deduplicated indigo + handmade

  // 4. Draft visibility rules on GET /products/:id
  const anonDraft = await inject(app, { path: `/api/v1/products/${draftId}` });
  assert.equal(anonDraft.status, 404);

  const otherDraft = await inject(app, {
    path: `/api/v1/products/${draftId}`,
    headers: { Authorization: `Bearer ${otherArtisanToken}` },
  });
  assert.equal(otherDraft.status, 404);

  const ownerDraft = await inject(app, {
    path: `/api/v1/products/${draftId}`,
    headers: { Authorization: `Bearer ${artisanToken}` },
  });
  assert.equal(ownerDraft.status, 200);

  const adminDraft = await inject(app, {
    path: `/api/v1/products/${draftId}`,
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(adminDraft.status, 200);

  // 5. GET /products/mine route ordering & RBAC
  const buyerMine = await inject(app, {
    path: '/api/v1/products/mine',
    headers: { Authorization: `Bearer ${buyerToken}` },
  });
  assert.equal(buyerMine.status, 403);

  const artisanMine = await inject(app, {
    path: '/api/v1/products/mine',
    headers: { Authorization: `Bearer ${artisanToken}` },
  });
  assert.equal(artisanMine.status, 200);
  assert.ok(artisanMine.body.items.some((p) => p.id === draftId && p.status === 'draft'));

  // 6. AI draft suggestion does not mutate or publish
  const aiRes = await inject(app, {
    method: 'POST',
    path: `/api/v1/products/${draftId}/ai-draft`,
    headers: { Authorization: `Bearer ${artisanToken}` },
  });
  assert.equal(aiRes.status, 200);
  const aiBody = aiRes.body;
  assert.equal(aiBody.applied, false);
  assert.ok(aiBody.suggestion.title);
  assert.ok(aiBody.suggestion.description);
  assert.ok(Array.isArray(aiBody.suggestion.tags));
  assert.equal(productsTable.find((p) => p.id === draftId).status, 'draft');

  // 7. PATCH rejects protected fields and recalculates fair-price on price change
  const protectedPatch = await inject(app, {
    method: 'PATCH',
    path: `/api/v1/products/${draftId}`,
    headers: { Authorization: `Bearer ${artisanToken}` },
    json: { status: 'published' },
  });
  assert.equal(protectedPatch.status, 400);

  const nonOwnerPatch = await inject(app, {
    method: 'PATCH',
    path: `/api/v1/products/${draftId}`,
    headers: { Authorization: `Bearer ${otherArtisanToken}` },
    json: { price_inr: 1400 },
  });
  assert.equal(nonOwnerPatch.status, 403);

  const validPatch = await inject(app, {
    method: 'PATCH',
    path: `/api/v1/products/${draftId}`,
    headers: { Authorization: `Bearer ${artisanToken}` },
    json: {
      title: aiBody.suggestion.title,
      price_inr: 1400,
      is_ai_generated: true,
      tags: ['ajrakh', 'kutch'],
    },
  });
  assert.equal(validPatch.status, 200);
  const patchedBody = validPatch.body;
  assert.equal(patchedBody.product.underprice_warned, false);
  assert.equal(patchedBody.product.is_ai_generated, true);
  assert.equal(patchedBody.product.status, 'draft');

  // 8. Image upload ownership check and invalid file rejection
  const pngBuffer = await createSamplePngBuffer();
  const forbiddenUpload = await inject(app, {
    method: 'POST',
    path: `/api/v1/products/${draftId}/images`,
    headers: { Authorization: `Bearer ${otherArtisanToken}` },
    multipart: {
      fieldName: 'image',
      filename: 'test.png',
      contentType: 'image/png',
      buffer: pngBuffer,
    },
  });
  assert.equal(forbiddenUpload.status, 403);

  const badFileUpload = await inject(app, {
    method: 'POST',
    path: `/api/v1/products/${draftId}/images`,
    headers: { Authorization: `Bearer ${artisanToken}` },
    multipart: {
      fieldName: 'image',
      filename: 'bad.png',
      contentType: 'image/png',
      buffer: Buffer.from('not-an-image'),
    },
  });
  assert.equal(badFileUpload.status, 400);

  // 9. Publish requires image by default, rejects non-owner, succeeds when image exists
  const publishNoImage = await inject(app, {
    method: 'PATCH',
    path: `/api/v1/products/${draftId}/publish`,
    headers: { Authorization: `Bearer ${artisanToken}` },
  });
  assert.equal(publishNoImage.status, 400);

  const publishNonOwner = await inject(app, {
    method: 'PATCH',
    path: `/api/v1/products/${draftId}/publish`,
    headers: { Authorization: `Bearer ${otherArtisanToken}` },
  });
  assert.equal(publishNonOwner.status, 403);

  // Simulate uploaded image in DB and publish
  productImagesTable.push({
    id: randomUUID(),
    product_id: draftId,
    original_private_key: 'SECRET/draft-original.png',
    sha256_hash: 'b'.repeat(64),
    public_url: 'https://cdn.example.com/public/draft.webp',
    blurhash: null,
    is_spin_frame: false,
    display_order: 0,
    created_at: new Date(),
  });

  const publishOk = await inject(app, {
    method: 'PATCH',
    path: `/api/v1/products/${draftId}/publish`,
    headers: { Authorization: `Bearer ${artisanToken}` },
  });
  assert.equal(publishOk.status, 200);
  const publishedBody = publishOk.body;
  assert.equal(publishedBody.product.status, 'published');
  assert.equal(publishedBody.product.approved_by_id, artisanUser.id);
  assert.ok(publishedBody.product.approved_at);
  assert.equal(JSON.stringify(publishedBody).includes('SECRET/draft-original.png'), false);
});
