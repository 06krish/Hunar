import crypto from 'node:crypto';
import { prisma } from '../db/prisma.js';
import { MAX_OTP_ATTEMPTS, OTP_TTL_MINUTES } from '../constants/auth.js';

export class AuthError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function hashOtp(code) {
  return crypto.createHash('sha256').update(String(code)).digest();
}

function otpMatches(code, storedHash) {
  if (typeof storedHash !== 'string') return false;
  const supplied = hashOtp(code);
  const stored = Buffer.from(storedHash, 'hex');
  return supplied.length === stored.length && crypto.timingSafeEqual(supplied, stored);
}

export async function requestOtp(phone) {
  const useMock = process.env.USE_MOCK_OTP === 'true';
  if (!useMock) {
    throw new AuthError('OTP delivery is not configured', 503);
  }

  const otp = '123456';
  const existingUser = await prisma.users.findUnique({ where: { phone } });

  await prisma.otp_codes.create({
    data: {
      user_id: existingUser?.id ?? null,
      phone,
      code_hash: hashOtp(otp).toString('hex'),
      expires_at: new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000),
      attempts: 0,
    },
  });

  return { devOtp: otp };
}

export async function verifyOtp({ phone, code, fullName, requestedRole }) {
  const now = new Date();
  const otpRecord = await prisma.otp_codes.findFirst({
    where: { phone, used_at: null, expires_at: { gt: now } },
    orderBy: { expires_at: 'desc' },
  });

  if (!otpRecord) throw new AuthError('OTP expired or not found');
  if ((otpRecord.attempts ?? 0) >= MAX_OTP_ATTEMPTS) {
    throw new AuthError('Too many failed attempts. Please request a new OTP.', 429);
  }

  if (!otpMatches(code, otpRecord.code_hash)) {
    await prisma.otp_codes.update({
      where: { id: otpRecord.id },
      data: { attempts: (otpRecord.attempts ?? 0) + 1 },
    });
    throw new AuthError('Invalid OTP');
  }

  let user = await prisma.users.findUnique({ where: { phone } });
  const isNewUser = !user;

  if (!user) {
    user = await prisma.users.create({
      data: {
        phone,
        role: requestedRole,
        full_name: fullName,
        is_active: true,
      },
    });
  }

  if (user.is_active === false) throw new AuthError('Account is deactivated', 403);

  await prisma.otp_codes.update({
    where: { id: otpRecord.id },
    data: { used_at: new Date(), user_id: user.id },
  });

  return { user, isNewUser };
}

export async function getCurrentUser(userId) {
  return prisma.users.findUnique({
    where: { id: userId },
    select: {
      id: true,
      phone: true,
      email: true,
      role: true,
      full_name: true,
      is_active: true,
      created_at: true,
      artisan_profiles: {
        select: {
          id: true,
          slug: true,
          display_name: true,
          verification_status: true,
        },
      },
    },
  });
}
