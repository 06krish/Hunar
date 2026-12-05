import { randomUUID } from 'node:crypto';
import { prisma } from '../db/prisma.js';

export class ArtisanServiceError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
  }
}

const artisanPublicSelect = {
  id: true,
  display_name: true,
  slug: true,
  village_name: true,
  bio: true,
  profile_photo_url: true,
  verification_status: true,
  is_featured: true,
  created_at: true,
  regions: { select: { id: true, name: true, state: true, centroid_lat: true, centroid_lng: true, geojson_code: true } },
  crafts: { select: { id: true, name: true, slug: true, description: true, region_id: true } },
};

const publicProductSelect = {
  id: true,
  title: true,
  description: true,
  category: true,
  price_inr: true,
  created_at: true,
  product_images: {
    select: { public_url: true, blurhash: true, display_order: true },
    orderBy: { display_order: 'asc' },
  },
};

function slugify(value) {
  const slug = value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 200).replace(/-$/g, '');
  return slug || `artisan-${randomUUID().slice(0, 8)}`;
}

async function findAvailableSlug(displayName) {
  const baseSlug = slugify(displayName);
  for (let suffix = 1; suffix <= 100; suffix += 1) {
    const slug = suffix === 1 ? baseSlug : `${baseSlug}-${suffix}`;
    const existing = await prisma.artisan_profiles.findUnique({ where: { slug }, select: { id: true } });
    if (!existing) return slug;
  }
  return null;
}

function paginate(limit, offset, rows) {
  const hasMore = rows.length > limit;
  return {
    rows: rows.slice(0, limit),
    meta: { limit, offset, returned: Math.min(rows.length, limit), has_more: hasMore, next_offset: hasMore ? offset + limit : null },
  };
}

export async function listArtisans({ region_id, craft_id, featured, limit, offset }) {
  const where = {
    ...(region_id ? { region_id } : {}),
    ...(craft_id ? { craft_id } : {}),
    ...(featured !== undefined ? { is_featured: featured === 'true' } : {}),
  };
  const rows = await prisma.artisan_profiles.findMany({
    where, select: artisanPublicSelect, orderBy: [{ created_at: 'desc' }, { id: 'desc' }], take: limit + 1, skip: offset,
  });
  return paginate(limit, offset, rows);
}

export async function listFeaturedArtisans({ limit, offset }) {
  const rows = await prisma.artisan_profiles.findMany({
    where: { is_featured: true }, select: artisanPublicSelect,
    orderBy: [{ created_at: 'desc' }, { id: 'desc' }], take: limit + 1, skip: offset,
  });
  return paginate(limit, offset, rows);
}

export async function listArtisanProducts(slug, { limit, offset }) {
  const artisan = await prisma.artisan_profiles.findUnique({ where: { slug }, select: { id: true } });
  if (!artisan) throw new ArtisanServiceError('Artisan not found', 404);
  const rows = await prisma.products.findMany({
    where: { artisan_id: artisan.id, status: 'published' }, select: publicProductSelect,
    orderBy: [{ created_at: 'desc' }, { id: 'desc' }], take: limit + 1, skip: offset,
  });
  return paginate(limit, offset, rows);
}

export async function getArtisan(slug) {
  const artisan = await prisma.artisan_profiles.findUnique({
    where: { slug },
    select: {
      ...artisanPublicSelect,
      products: {
        where: { status: 'published' }, select: publicProductSelect,
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
      },
    },
  });
  if (!artisan) throw new ArtisanServiceError('Artisan not found', 404);
  return artisan;
}

export async function createArtisanProfile(userId, data) {
  const existing = await prisma.artisan_profiles.findUnique({ where: { user_id: userId }, select: { id: true } });
  if (existing) throw new ArtisanServiceError('An artisan profile already exists for this user', 409);
  const slug = await findAvailableSlug(data.display_name);
  if (!slug) throw new ArtisanServiceError('Could not generate a unique artisan slug', 409);
  return prisma.artisan_profiles.create({
    data: { ...data, user_id: userId, slug, verification_status: 'unverified', is_featured: false },
    select: artisanPublicSelect,
  });
}

export async function updateArtisanProfile(user, profileId, data) {
  const existing = await prisma.artisan_profiles.findUnique({
    where: { id: profileId },
    select: { id: true, user_id: true, artisan_groups: { select: { coordinator_id: true } } },
  });
  if (!existing) throw new ArtisanServiceError('Artisan profile not found', 404);
  const isOwner = user.role === 'artisan' && existing.user_id === user.id;
  const isCoordinator = user.role === 'coordinator' && existing.artisan_groups?.coordinator_id === user.id;
  if (!isOwner && !isCoordinator) throw new ArtisanServiceError('You cannot update this artisan profile', 403);
  return prisma.artisan_profiles.update({ where: { id: existing.id }, data, select: artisanPublicSelect });
}

export async function createGroup(userId, data) {
  return prisma.artisan_groups.create({
    data: { ...data, coordinator_id: userId },
    select: { id: true, name: true, region_id: true, coordinator_id: true, created_at: true },
  });
}

export async function listMyGroups(userId) {
  return prisma.artisan_groups.findMany({
    where: { coordinator_id: userId },
    select: {
      id: true, name: true, region_id: true, coordinator_id: true, created_at: true,
      regions: { select: { id: true, name: true, state: true } },
      artisan_profiles: { select: { id: true, display_name: true, slug: true }, orderBy: { display_name: 'asc' } },
    },
    orderBy: { created_at: 'desc' },
  });
}

export async function addArtisanToGroup(user, groupId, artisanProfileId) {
  const group = await prisma.artisan_groups.findUnique({ where: { id: groupId }, select: { id: true, coordinator_id: true } });
  if (!group) throw new ArtisanServiceError('Group not found', 404);
  if (user.role !== 'admin' && group.coordinator_id !== user.id) throw new ArtisanServiceError('You do not own this group', 403);
  const artisan = await prisma.artisan_profiles.findUnique({ where: { id: artisanProfileId }, select: { id: true } });
  if (!artisan) throw new ArtisanServiceError('Artisan profile not found', 404);
  return prisma.artisan_profiles.update({
    where: { id: artisan.id }, data: { group_id: group.id },
    select: { id: true, group_id: true, display_name: true, slug: true },
  });
}
