import { authConfig } from '../config/auth.config.js';
import * as authService from '../services/auth.service.js';
import { clearAuthCookies, setAuthCookies } from '../utils/token.js';

function handleError(res, err) {
  return res.status(err.statusCode || 500).json({ error: err.statusCode ? err.message : 'Unable to complete authentication request' });
}

export async function requestOtp(req, res) {
  try { return res.json(await authService.requestOtp(req.body?.email)); }
  catch (err) { return handleError(res, err); }
}

export async function verifyOtp(req, res) {
  try {
    const { isNewUser, user, accessToken, refreshToken } = await authService.verifyOtp({
      email: req.body?.email, code: req.body?.code, fullName: req.body?.full_name, role: req.body?.role,
    });
    setAuthCookies(res, { accessToken, refreshToken });
    return res.json({ isNewUser, user });
  } catch (err) { return handleError(res, err); }
}

export async function refresh(req, res) {
  try {
    const incomingToken = req.cookies?.[authConfig.cookies.refreshName];
    const { user, accessToken, refreshToken } = await authService.refreshSession(incomingToken);
    setAuthCookies(res, { accessToken, refreshToken });
    return res.json({ message: 'Token refreshed', user });
  } catch (err) { return handleError(res, err); }
}

export async function me(req, res) {
  try { return res.json({ user: await authService.getCurrentUser(req.user) }); }
  catch (err) { return handleError(res, err); }
}

export function logout(_req, res) {
  clearAuthCookies(res);
  return res.json({ message: 'Logged out' });
}
