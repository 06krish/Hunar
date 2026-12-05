import { prisma } from '../db/prisma.js';
import { authConfig } from '../config/auth.config.js';
import { AppError } from '../utils/appError.js';
import { dispatchOtp, generateOtp, hashOtp } from '../utils/otp.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../utils/token.js';
import { logAudit } from '../utils/audit.js';

const PUBLIC_USER_SELECT = {
  id: true, phone: true, email: true, role: true, full_name: true, is_active: true, created_at: true,
};

export async function requestOtp(rawEmail) {
  const email = rawEmail?.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AppError('Valid email address is required', 400);
  const otp = generateOtp();
  const existingUser = await prisma.users.findUnique({ where: { email }, select: { id: true } });
  await prisma.otp_codes.create({
    data: {
      user_id: existingUser?.id ?? null,
      email,
      code_hash: hashOtp(otp),
      expires_at: new Date(Date.now() + authConfig.otp.ttlMinutes * 60 * 1000),
      attempts: 0,
    },
  });
  const delivery = await dispatchOtp(email, otp);
  return { message: 'OTP sent to your email', ...(delivery.devOtp && { devOtp: delivery.devOtp }) };
}

export async function verifyOtp({ email: rawEmail, code: rawCode, fullName, role }) {
  const email = rawEmail?.trim().toLowerCase();
  const code = String(rawCode || '').trim();
  if (!email || !code) throw new AppError('Email and OTP code are required', 400);
  const otpRecord = await prisma.otp_codes.findFirst({
    where: { email, used_at: null, expires_at: { gt: new Date() } },
    orderBy: { expires_at: 'desc' },
  });
  if (!otpRecord) throw new AppError('OTP expired or not found', 400);
  if ((otpRecord.attempts ?? 0) >= authConfig.otp.maxAttempts) throw new AppError('Too many failed attempts. Please request a new OTP.', 429);
  if (otpRecord.code_hash !== hashOtp(code)) {
    await prisma.otp_codes.update({ where: { id: otpRecord.id }, data: { attempts: (otpRecord.attempts ?? 0) + 1 } });
    throw new AppError('Invalid OTP', 400);
  }
  const safeRole = authConfig.roles.allowedSelfSignup.includes(role) ? role : authConfig.roles.defaultSignupRole;
  let user = await prisma.users.findUnique({ where: { email }, select: PUBLIC_USER_SELECT });
  const isNewUser = !user;
  if (!user) {
    user = await prisma.users.create({
      data: { email, role: safeRole, full_name: fullName?.trim() || null, is_active: true },
      select: PUBLIC_USER_SELECT,
    });
  }
  if (user.is_active === false) throw new AppError('Account is deactivated', 403);
  await prisma.otp_codes.update({ where: { id: otpRecord.id }, data: { used_at: new Date(), user_id: user.id } });
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  await logAudit({ actorId: user.id, action: isNewUser ? 'USER_SIGNUP' : 'USER_LOGIN', targetType: 'user', targetId: user.id, metadata: { email: user.email, role: user.role } });
  return { isNewUser, user, accessToken, refreshToken };
}

export async function refreshSession(refreshToken) {
  if (!refreshToken) throw new AppError('Refresh token required', 401);
  let payload;
  try { payload = verifyRefreshToken(refreshToken); } catch { throw new AppError('Invalid or expired refresh token', 401); }
  const user = await prisma.users.findUnique({ where: { id: payload.sub }, select: PUBLIC_USER_SELECT });
  if (!user || user.is_active === false) throw new AppError('User account unavailable', 401);
  return { user, accessToken: signAccessToken(user), refreshToken: signRefreshToken(user) };
}

export async function getCurrentUser(user) {
  const artisanProfile = await prisma.artisan_profiles.findUnique({
    where: { user_id: user.id },
    select: { id: true, slug: true, display_name: true, verification_status: true },
  });
  return { ...user, artisan_profile: artisanProfile };
}
