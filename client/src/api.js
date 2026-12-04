import { errorMessage } from './errors';

const API_URL = import.meta.env.VITE_API_URL || '';

let accessToken = null;
let onTokenChange = () => {};

export function setAccessToken(token) {
  accessToken = token;
  onTokenChange(token);
}
export function getAccessToken() {
  return accessToken;
}
export function subscribeToken(fn) {
  onTokenChange = fn;
}

async function refresh() {
  const res = await fetch(`${API_URL}/api/v1/auth/refresh`, {
    method: 'POST',
    credentials: 'include',
  });
  if (!res.ok) {
    setAccessToken(null);
    return false;
  }
  const body = await res.json();
  setAccessToken(body.accessToken);
  return true;
}

/** Fetch wrapper: attaches the access token, retries once after refresh on 401. */
export async function api(path, { method = 'GET', body, formData } = {}) {
  const doFetch = () =>
    fetch(`${API_URL}/api/v1${path}`, {
      method,
      credentials: 'include',
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: formData ? formData : body ? JSON.stringify(body) : undefined,
    });

  let res;
  try {
    res = await doFetch();
  } catch {
    const err = new Error(errorMessage('NETWORK'));
    err.code = 'NETWORK';
    throw err;
  }
  if (res.status === 401 && accessToken) {
    const ok = await refresh();
    if (ok) res = await doFetch();
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = data?.error?.code || (res.status === 429 ? 'RATE_LIMITED' : undefined);
    const err = new Error(errorMessage(code, data?.error?.message));
    err.serverMessage = data?.error?.message;
    err.code = code;
    err.status = res.status;
    throw err;
  }
  return data;
}

export { refresh };
