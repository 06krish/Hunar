import { prisma } from '../db/prisma.js';
import { authConfig } from '../config/auth.config.js';
import { AppError } from '../utils/appError.js';
import { dispatchOtp, generateOtp, hashOtp } from '../utils/otp.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../utils/token.js';
import { logAudit } from '../utils/audit.js';
import bcrypt from 'bcryptjs';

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

export async function registerWithPassword({ email: rawEmail, password, fullName, role }) {
  const email = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AppError('Valid email address is required', 400);
  if (typeof password !== 'string' || password.length < 6) throw new AppError('Password must be at least 6 characters', 400);
  const safeRole = authConfig.roles.allowedSelfSignup.includes(role) ? role : authConfig.roles.defaultSignupRole;
  const existing = await prisma.users.findUnique({ where: { email } });
  if (existing?.password_hash) throw new AppError('An account with this email already exists', 409);
  if (existing?.is_active === false) throw new AppError('Account is deactivated', 403);
  const password_hash = await bcrypt.hash(password, 10);
  const user = existing
    ? await prisma.users.update({ where: { id: existing.id }, data: { password_hash, full_name: fullName?.trim() || existing.full_name, role: safeRole, is_active: true }, select: PUBLIC_USER_SELECT })
    : await prisma.users.create({ data: { email, password_hash, full_name: fullName?.trim() || null, role: safeRole, is_active: true }, select: PUBLIC_USER_SELECT });
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  await logAudit({ actorId: user.id, action: 'USER_SIGNUP', targetType: 'user', targetId: user.id, metadata: { email, role: user.role } });
  return { user, accessToken, refreshToken };
}

export async function loginWithPassword({ email: rawEmail, password }) {
  const email = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
  if (!email || typeof password !== 'string' || !password) throw new AppError('Email and password are required', 400);
  const user = await prisma.users.findUnique({ where: { email } });
  if (!user?.password_hash || !(await bcrypt.compare(password, user.password_hash))) throw new AppError('Invalid email or password', 401);
  if (user.is_active === false) throw new AppError('Account is deactivated', 403);
  const safeUser = { id: user.id, email: user.email, phone: user.phone, role: user.role, full_name: user.full_name, is_active: user.is_active, created_at: user.created_at };
  const accessToken = signAccessToken(safeUser);
  const refreshToken = signRefreshToken(safeUser);
  await logAudit({ actorId: user.id, action: 'USER_LOGIN', targetType: 'user', targetId: user.id, metadata: { email, role: user.role } });
  return { user: safeUser, accessToken, refreshToken };
}

export async function resetPasswordWithOtp({ email: rawEmail, code, newPassword }) {
  const email = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
  const normalizedCode = String(code ?? '').trim();
  if (!email || !normalizedCode) throw new AppError('Email and OTP code are required', 400);
  if (typeof newPassword !== 'string' || newPassword.length < 6) throw new AppError('New password must be at least 6 characters', 400);
  const now = new Date();
  const activeOtpRecords = await prisma.otp_codes.findMany({
    where: { email, used_at: null, expires_at: { gt: now } },
    select: { id: true, code_hash: true, attempts: true },
    orderBy: { expires_at: 'desc' },
    take: 10,
  });
  const otpRecord = activeOtpRecords.find((record) => record.code_hash === hashOtp(normalizedCode));
  if (!otpRecord) {
    const latestRecord = activeOtpRecords[0];
    const reason = latestRecord ? 'code_mismatch' : 'no_active_record';
    const latestUnusedRecord = latestRecord || await prisma.otp_codes.findFirst({
      where: { email, used_at: null },
      select: { expires_at: true },
      orderBy: { expires_at: 'desc' },
    });
    console.warn('PASSWORD_RESET_OTP_REJECTED:', {
      reason,
      activeOtpCount: activeOtpRecords.length,
      latestExpiry: latestUnusedRecord?.expires_at ?? null,
    });
    if (!latestRecord) throw new AppError('OTP expired or not found. Please request a new OTP.', 400);
    if ((latestRecord.attempts ?? 0) >= authConfig.otp.maxAttempts) {
      throw new AppError('Too many failed attempts. Please request a new OTP.', 429);
    }
    await prisma.otp_codes.update({
      where: { id: latestRecord.id },
      data: { attempts: (latestRecord.attempts ?? 0) + 1 },
    });
    throw new AppError('Invalid OTP code. Check the latest email or request a new code.', 400);
  }
  if ((otpRecord.attempts ?? 0) >= authConfig.otp.maxAttempts) {
    throw new AppError('Too many failed attempts. Please request a new OTP.', 429);
  }
  const user = await prisma.users.findUnique({ where: { email }, select: { id: true } });
  if (!user) throw new AppError('No account found with this email', 404);
  const password_hash = await bcrypt.hash(newPassword, 10);
  await prisma.$transaction([
    prisma.users.update({ where: { id: user.id }, data: { password_hash } }),
    prisma.otp_codes.update({ where: { id: otpRecord.id }, data: { used_at: new Date() } }),
  ]);
  return { message: 'Password updated successfully' };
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
