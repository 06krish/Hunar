import jwt from 'jsonwebtoken';
import { ALLOWED_SIGNUP_ROLES, AUTH_TOKEN_TTL } from '../constants/auth.js';
import { AuthError, getCurrentUser, requestOtp, verifyOtp } from '../services/authService.js';
import { logAudit } from '../utils/audit.js';

function reportError(res, err, operation) {
  if (err instanceof AuthError) {
    return res.status(err.status).json({ error: err.message });
  }
  console.error(`${operation} failed:`, err);
  return res.status(500).json({ error: 'Unable to complete authentication request' });
}

export async function requestOtpHandler(req, res) {
  const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
  if (!phone) return res.status(400).json({ error: 'Phone number is required' });

  try {
    const result = await requestOtp(phone);
    return res.json({ message: 'OTP sent successfully', ...result });
  } catch (err) {
    return reportError(res, err, 'OTP request');
  }
}

export async function verifyOtpHandler(req, res) {
  if (!process.env.JWT_SECRET) {
    console.error('JWT_SECRET is not configured');
    return res.status(500).json({ error: 'Authentication is not configured' });
  }

  const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
  const code = typeof req.body?.code === 'string' || typeof req.body?.code === 'number'
    ? String(req.body.code).trim()
    : '';
  const fullName = typeof req.body?.full_name === 'string' ? req.body.full_name.trim() || null : null;
  const requestedRole = req.body?.role ?? 'buyer';

  if (!phone || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: 'A phone number and six-digit OTP code are required' });
  }
  if (!ALLOWED_SIGNUP_ROLES.includes(requestedRole)) {
    return res.status(400).json({ error: `role must be one of: ${ALLOWED_SIGNUP_ROLES.join(', ')}` });
  }

  try {
    const { user, isNewUser } = await verifyOtp({ phone, code, fullName, requestedRole });
    const token = jwt.sign({ sub: user.id, role: user.role }, process.env.JWT_SECRET, {
      expiresIn: AUTH_TOKEN_TTL,
    });

    res.cookie('access_token', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/',
    });

    await logAudit({
      actorId: user.id,
      action: isNewUser ? 'USER_SIGNUP' : 'USER_LOGIN',
      targetType: 'user',
      targetId: user.id,
      metadata: { phone: user.phone, role: user.role },
    });

    return res.json({
      isNewUser,
      user: {
        id: user.id,
        phone: user.phone,
        email: user.email,
        role: user.role,
        full_name: user.full_name,
      },
    });
  } catch (err) {
    return reportError(res, err, 'OTP verification');
  }
}

export async function currentUserHandler(req, res) {
  try {
    const user = await getCurrentUser(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    return res.json({ user });
  } catch (err) {
    return reportError(res, err, 'Current user lookup');
  }
}

export function logoutHandler(_req, res) {
  res.clearCookie('access_token', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  });
  return res.json({ message: 'Logged out' });
}
