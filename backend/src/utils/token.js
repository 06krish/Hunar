import jwt from 'jsonwebtoken';
import { authConfig } from '../config/auth.config.js';

export function signAccessToken(user) {
  return jwt.sign({ sub: user.id, role: user.role, type: 'access' }, authConfig.jwt.accessSecret, { expiresIn: authConfig.jwt.accessExpiresIn });
}

export function signRefreshToken(user) {
  return jwt.sign({ sub: user.id, type: 'refresh' }, authConfig.jwt.refreshSecret, { expiresIn: authConfig.jwt.refreshExpiresIn });
}

function verify(token, secret, type) {
  const payload = jwt.verify(token, secret);
  if (typeof payload !== 'object' || payload.type !== type || !payload.sub) throw new Error(`Invalid ${type} token`);
  return payload;
}

export const verifyAccessToken = (token) => verify(token, authConfig.jwt.accessSecret, 'access');
export const verifyRefreshToken = (token) => verify(token, authConfig.jwt.refreshSecret, 'refresh');

export function setAuthCookies(res, { accessToken, refreshToken }) {
  res.cookie(authConfig.cookies.accessName, accessToken, { ...authConfig.cookies.baseOptions, maxAge: authConfig.cookies.accessMaxAgeMs, path: '/' });
  res.cookie(authConfig.cookies.refreshName, refreshToken, { ...authConfig.cookies.baseOptions, maxAge: authConfig.cookies.refreshMaxAgeMs, path: authConfig.cookies.refreshPath });
}

export function clearAuthCookies(res) {
  res.clearCookie(authConfig.cookies.accessName, { ...authConfig.cookies.baseOptions, path: '/' });
  res.clearCookie(authConfig.cookies.refreshName, { ...authConfig.cookies.baseOptions, path: authConfig.cookies.refreshPath });
}
