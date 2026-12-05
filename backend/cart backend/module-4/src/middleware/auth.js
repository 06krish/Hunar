import jwt from 'jsonwebtoken';
import { AppError } from '../utils/appError.js';

export function requireAuth(req, res, next) {
  if (req.user) return next();

  const authorization = req.headers.authorization;
  const token = authorization?.startsWith('Bearer ')
    ? authorization.slice('Bearer '.length)
    : null;
  if (!token) {
    return next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
  }
  if (!process.env.JWT_SECRET) {
    return next(new AppError(500, 'AUTH_CONFIG_ERROR', 'JWT_SECRET is not configured'));
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    const id = typeof payload === 'object' && payload
      ? payload.id ?? payload.sub
      : null;
    const role = typeof payload === 'object' && payload ? payload.role : null;
    if (typeof id !== 'string' || typeof role !== 'string') {
      return next(new AppError(401, 'UNAUTHORIZED', 'Invalid authentication token'));
    }
    req.user = { id, role };
    return next();
  } catch (error) {
    if (
      error instanceof jwt.JsonWebTokenError
      || error instanceof jwt.TokenExpiredError
      || error instanceof jwt.NotBeforeError
    ) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Invalid or expired authentication token'));
    }
    return next(error);
  }
}

export function requireRole(...allowedRoles) {
  return function roleMiddleware(req, res, next) {
    if (!req.user) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError(403, 'FORBIDDEN', 'Insufficient role'));
    }
    return next();
  };
}
