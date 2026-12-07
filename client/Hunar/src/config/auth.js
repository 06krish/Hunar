const env = import.meta.env || {}

const signupRoles = (env.VITE_SIGNUP_ROLES || 'buyer,artisan')
  .split(',')
  .map(role => role.trim())
  .filter(Boolean)

export const authUiConfig = Object.freeze({
  endpoints: Object.freeze({
    requestOtp: '/auth/otp/request',
    verifyOtp: '/auth/otp/verify',
    refresh: '/auth/refresh',
    currentUser: '/auth/me',
    logout: '/auth/logout',
  }),
  otpLength: Number(env.VITE_OTP_LENGTH) || 6,
  otpTtlMinutes: Number(env.VITE_OTP_TTL_MINUTES) || 10,
  signupRoles,
  defaultSignupRole: env.VITE_DEFAULT_SIGNUP_ROLE || signupRoles[0] || 'buyer',
})
