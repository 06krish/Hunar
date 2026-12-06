import { prisma } from '../db/prisma.js';
import { authConfig } from '../config/auth.config.js';
import { verifyAccessToken } from '../utils/token.js';

async function resolveUserFromRequest(req) {
  const bearerToken = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7)
    : null;
  const token = bearerToken ?? req.cookies?.[authConfig.cookies.accessName];

  if (!token) {
    return null;
  }

  const payload = verifyAccessToken(token);
  const user = await prisma.users.findUnique({
    where: { id: payload.sub },
    select: {
      id: true,
      phone: true,
      email: true,
      role: true,
      full_name: true,
      is_active: true,
      created_at: true,
    },
  });

  if (!user || user.is_active === false) {
    return undefined;
  }

  return user;
}

export async function requireAuth(req, res, next) {
  try {
    const user = await resolveUserFromRequest(req);
    if (user === null) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!user) {
      return res.status(401).json({ error: 'Invalid authentication token' });
    }

    req.user = user;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired authentication token' });
  }
}

export async function optionalAuth(req, _res, next) {
  try {
    const user = await resolveUserFromRequest(req);
    req.user = user || null;
  } catch {
    req.user = null;
  }
  return next();
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden: insufficient permissions' });
    }
    return next();
  };
}
