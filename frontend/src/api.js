/** Thin API client. The token is kept in sessionStorage for the browser session. */

export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/$/, '');

const TOKEN_KEY = 'inventory.token';

export const getToken = () => sessionStorage.getItem(TOKEN_KEY);
export const setToken = (token) => sessionStorage.setItem(TOKEN_KEY, token);
export const clearToken = () => sessionStorage.removeItem(TOKEN_KEY);

/** Raised for 401 responses so the UI can return to the login page. */
export class UnauthorizedError extends Error {}

async function request(path, { method = 'GET', body, auth = true } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth && getToken()) headers.Authorization = `Bearer ${getToken()}`;

  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await response.json().catch(() => ({}));

  if (response.status === 401 && auth) throw new UnauthorizedError(data.error);
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

export const login = (username, password) =>
  request('/api/auth/login', { method: 'POST', body: { username, password }, auth: false });

export const fetchStock = () => request('/api/inventory/stock');
export const fetchLedger = (limit = 100) => request(`/api/inventory/ledger?limit=${limit}`);
export const simulate = (count) =>
  request('/api/inventory/simulate', { method: 'POST', body: { count } });

/** URL of the Server-Sent Events stream (token passed as query because EventSource has no headers). */
export const streamUrl = () => `${API_URL}/api/inventory/stream?token=${encodeURIComponent(getToken())}`;
