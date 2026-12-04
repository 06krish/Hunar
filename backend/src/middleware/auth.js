import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';

const userIdSchema = z.string().uuid();

export async function requireAuth(req, res, next) {
  const authorization = req.get('authorization');
  const bearerToken = authorization?.startsWith('Bearer ')
    ? authorization.slice('Bearer '.length)
    : null;
  const token = bearerToken || req.cookies?.access_token || req.cookies?.accessToken;
  const devAuthEnabled =
    process.env.NODE_ENV !== 'production' && process.env.DEV_AUTH_BYPASS === 'true';
  let userId;

  if (!token && devAuthEnabled) {
    userId = process.env.DEV_AUTH_USER_ID;
  } else if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  } else {
    if (!process.env.JWT_SECRET) {
      console.error('JWT_SECRET is not configured');
      return res.status(500).json({ error: 'Authentication is not configured' });
    }

    let payload;
    try {
      payload = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }

    userId =
      typeof payload === 'object' && payload !== null
        ? payload.sub || payload.id || payload.userId
        : null;
  }

  if (!userIdSchema.safeParse(userId).success) {
    return res.status(401).json({
      error: devAuthEnabled && !token
        ? 'Set DEV_AUTH_USER_ID to an existing user UUID'
        : 'Invalid or expired token',
    });
  }

  const user = await prisma.users.findUnique({
    where: { id: userId },
    select: { id: true, role: true, is_active: true },
  });

  if (!user || user.is_active === false) {
    return res.status(401).json({ error: 'Invalid or inactive account' });
  }

  req.user = { id: user.id, role: user.role };
  return next();
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have permission to perform this action' });
    }

    return next();
  };
}
