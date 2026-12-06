const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || 'Unable to complete your request.');
    error.response = { data, status: response.status };
    throw error;
  }
  return { data };
}

const post = (path, body) => request(path, { method: 'POST', body: JSON.stringify(body) });

export const registerApi = (details) => post('/auth/register', details);
export const loginApi = (credentials) => post('/auth/login', credentials);
export const requestOtpApi = (email) => post('/auth/otp/request', { email });
export const resetPasswordApi = (details) => post('/auth/password/reset', details);
export const getMeApi = () => request('/auth/me');
export const refreshSessionApi = () => post('/auth/refresh', {});
export const logoutApi = () => post('/auth/logout', {});
