import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';

const router = Router();
const uuidSchema = z.string().uuid();

router.get('/regions', async (_req, res) => {
  const regions = await prisma.regions.findMany({
    select: {
      id: true,
      name: true,
      state: true,
      centroid_lat: true,
      centroid_lng: true,
      geojson_code: true,
    },
    orderBy: { name: 'asc' },
  });

  return res.json({ regions });
});

router.get('/crafts', async (req, res) => {
  const regionId = req.query.region_id;

  if (regionId !== undefined && !uuidSchema.safeParse(regionId).success) {
    return res.status(400).json({ error: 'region_id must be a valid UUID' });
  }

  const crafts = await prisma.crafts.findMany({
    where: regionId ? { region_id: regionId } : undefined,
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      region_id: true,
      regions: { select: { name: true, state: true } },
    },
    orderBy: { name: 'asc' },
  });

  return res.json({
    crafts: crafts.map(({ regions, ...craft }) => ({
      ...craft,
      region_name: regions?.name ?? null,
      state: regions?.state ?? null,
    })),
  });
});

export default router;
