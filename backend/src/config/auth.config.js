const isProd = process.env.NODE_ENV === 'production';
const useMockOtp = process.env.USE_MOCK_OTP === 'true';

function requireEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

const smtpUser = process.env.SMTP_USER?.trim();
// Google displays App Passwords in groups; SMTP expects the uninterrupted value.
const smtpPass = process.env.SMTP_PASS?.replace(/\s+/g, '');
const smtpFrom = process.env.EMAIL_FROM?.trim();
const hasPlaceholder = (value) => /your-email|example\.com|replace-with|paste-/i.test(value || '');

if (!useMockOtp && (!smtpUser || !smtpPass || !smtpFrom || hasPlaceholder(smtpUser) || hasPlaceholder(smtpFrom))) {
  throw new Error('Set real SMTP_USER, SMTP_PASS, and EMAIL_FROM values when USE_MOCK_OTP is false');
}

export const authConfig = {
  jwt: {
    accessSecret: requireEnv('JWT_ACCESS_SECRET'),
    refreshSecret: requireEnv('JWT_REFRESH_SECRET'),
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },
  cookies: {
    accessName: 'access_token',
    refreshName: 'refresh_token',
    accessMaxAgeMs: Number(process.env.JWT_ACCESS_MAX_AGE_MS) || 900000,
    refreshMaxAgeMs: Number(process.env.JWT_REFRESH_MAX_AGE_MS) || 604800000,
    baseOptions: { httpOnly: true, sameSite: 'lax', secure: isProd },
    refreshPath: '/api/v1/auth',
  },
  otp: {
    ttlMinutes: Number(process.env.OTP_TTL_MINUTES) || 10,
    maxAttempts: Number(process.env.OTP_MAX_ATTEMPTS) || 5,
    useMock: useMockOtp,
    mockCode: process.env.MOCK_OTP_CODE || '123456',
  },
  mail: {
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER,
    pass: smtpPass,
    from: process.env.EMAIL_FROM || process.env.SMTP_USER,
  },
  roles: { allowedSelfSignup: ['buyer', 'artisan'], defaultSignupRole: 'buyer' },
};
