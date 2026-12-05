export const ALLOWED_SIGNUP_ROLES = Object.freeze(['buyer', 'artisan']);
export const OTP_TTL_MINUTES = Number(process.env.OTP_TTL_MINUTES) || 10;
export const MAX_OTP_ATTEMPTS = Number(process.env.MAX_OTP_ATTEMPTS) || 5;
export const AUTH_TOKEN_TTL = process.env.AUTH_TOKEN_TTL || '7d';
