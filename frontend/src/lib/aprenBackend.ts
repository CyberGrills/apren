const API_BASE = (import.meta.env.VITE_APREN_API_URL || 'https://apren-backend.onrender.com').replace(/\/$/, '');
const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
const SESSION_KEY = '7even.apren.admin-session';

export interface AprenAuthSession {
  access_token: string;
  refresh_token: string;
  expires_at?: number;
  expires_in?: number;
  token_type: string;
  user: { id: string; email?: string; app_metadata?: { role?: string } };
}
export interface AprenActor {
  role: 'guest' | 'partner' | 'admin';
  id?: string;
  staffId?: string;
  email: string;
  fullName: string;
  adminRole?: 'SUPER' | 'REVIEWER' | 'FINANCE' | 'SUPPORT';
}
export class AprenApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId?: string;
  readonly details?: unknown;

  constructor(
    message: string,
    status: number,
    code: string,
    requestId?: string,
    details?: unknown,
  ) {
    super(message);
    this.name = 'AprenApiError';
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.details = details;
  }
}
function configuration() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error('Admin authentication is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in the frontend deployment environment.');
  }
}
function readSession(): AprenAuthSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as AprenAuthSession) : null;
  } catch {
    return null;
  }
}
function saveSession(session: AprenAuthSession | null) {
  if (session) {
    const expiresAt = session.expires_at ?? Math.floor(Date.now() / 1000) + (session.expires_in ?? 3600);
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ ...session, expires_at: expiresAt }));
  } else sessionStorage.removeItem(SESSION_KEY);
}
async function authRequest<T>(path: string, body: unknown): Promise<T> {
  configuration();
  const response = await fetch(`${SUPABASE_URL}/auth/v1/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new AprenApiError(
      typeof result.msg === 'string' ? result.msg : typeof result.message === 'string' ? result.message : 'Authentication failed.',
      response.status,
      typeof result.error_code === 'string' ? result.error_code : 'AUTHENTICATION_FAILED',
    );
  }
  return result as T;
}
export async function signInAdmin(email: string, password: string): Promise<AprenAuthSession> {
  const session = await authRequest<AprenAuthSession>('token?grant_type=password', { email, password });
  saveSession(session);
  return session;
}
export async function signOutAdmin(): Promise<void> {
  const session = await getAprenSession();
  if (session) {
    await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
      method: 'POST',
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${session.access_token}` },
    }).catch(() => {});
  }
  saveSession(null);
}
export async function getAprenSession(): Promise<AprenAuthSession | null> {
  const session = readSession();
  if (!session) return null;
  const expiresAt = session.expires_at ?? (session.expires_in ? Date.now() / 1000 + session.expires_in : 0);
  if (expiresAt > Date.now() / 1000 + 60) return session;
  if (!session.refresh_token) {
    saveSession(null);
    return null;
  }
  try {
    const refreshed = await authRequest<AprenAuthSession>('token?grant_type=refresh_token', {
      refresh_token: session.refresh_token,
    });
    saveSession(refreshed);
    return refreshed;
  } catch {
    saveSession(null);
    return null;
  }
}
export async function aprenApi<T>(
  path: string,
  options: { method?: string; body?: unknown; idempotencyKey?: string; signal?: AbortSignal } = {},
): Promise<T> {
  const session = await getAprenSession();
  const headers = new Headers({ Accept: 'application/json', 'Accept-Language': 'en' });
  if (session?.access_token) headers.set('Authorization', `Bearer ${session.access_token}`);
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');
  if (options.idempotencyKey) headers.set('Idempotency-Key', options.idempotencyKey);
  const response = await fetch(`${API_BASE}${path.startsWith('/') ? path : `/${path}`}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: options.signal,
  });
  if (response.status === 204) return undefined as T;
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const error = payload?.error ?? {};
    throw new AprenApiError(
      typeof error.message === 'string' ? error.message : 'The 7even API request failed.',
      response.status,
      typeof error.code === 'string' ? error.code : 'REQUEST_FAILED',
      typeof error.requestId === 'string' ? error.requestId : undefined,
      error.details,
    );
  }
  if (!payload || !Object.prototype.hasOwnProperty.call(payload, 'data')) {
    throw new Error('The 7even API returned an unreadable response.');
  }
  return payload.data as T;
}
export async function getAprenActor(): Promise<AprenActor> {
  return aprenApi<AprenActor>('/v1/me');
}
export function clearAprenSession() {
  saveSession(null);
}
