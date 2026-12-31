// Every request goes through here. The site knows the API's address and nothing else: no keys,
// no passwords, no tokens. Signing in sets a cookie that scripts cannot read, and the API
// checks it on every request.

import { ApiError } from './errors.ts';
import type { Admin } from './types.ts';

const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');

const onThisComputer = /^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(API_URL);

/** True when no API address is set: the site then runs on built-in sample data. */
export const sampleMode = API_URL === '';

/** Lets people see the loading and error states of every screen while on sample data. */
export const sampleSwitches = { slow: false, broken: false };

let onSignedOut = () => {};
export const whenSignedOut = (run: () => void) => { onSignedOut = run; };

export async function api<T = void>(method: 'GET' | 'POST' | 'PUT', path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  if (sampleMode) return sample<T>(method, path, body);
  let response: Response;
  let text: string;
  try {
    response = await fetch(API_URL + path, {
      method, signal, credentials: 'include',
      // Other sites cannot send X-Client without the API's permission, so they cannot use the cookie.
      // For a form with a file the browser writes the content type itself.
      headers: { 'X-Client': 'admin', ...(body === undefined || body instanceof FormData ? {} : { 'Content-Type': 'application/json' }) },
      body: body === undefined || body instanceof FormData ? body : JSON.stringify(body),
    });
    text = await response.text();
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(0, 'offline', onThisComputer
      ? `The backend isn’t running at ${API_URL}. Open the folder nexoracapism_backend in a terminal, run “make dev”, then try again.`
      : 'Can’t reach Nexoracapism. Check your connection and try again.');
  }
  let json: unknown;
  try { json = text ? JSON.parse(text) : undefined; } catch { json = undefined; }
  if (response.ok) return json as T;
  const failure = (json as { error?: { code: string; message: string } } | undefined)?.error;
  if (failure?.code === 'signed_out') onSignedOut();
  throw new ApiError(response.status, failure?.code ?? 'server_error', failure?.message ?? 'Something went wrong. Please try again.');
}

/** Turns a link from the API, such as a signed media link, into a full one. */
export const fileUrl = (path: string) => (path.startsWith('/') && !path.startsWith('//') ? API_URL + path : path);

// Sample data ----------------------------------------------------------------------------------

const SAMPLE_SESSION = 'nx_admin_sample_session';
const sampleAdmin: Admin = { id: 'sample', display_name: 'Sample Admin', email: 'admin@example.com', not_ready: [] };
let sampleDb: Promise<typeof import('./mock/server.ts') & { db: ReturnType<typeof import('./mock/server.ts')['createDb']> }> | undefined;

async function sample<T>(method: string, path: string, body: unknown): Promise<T> {
  // Loaded only when needed, so a site connected to the real API never downloads it.
  sampleDb ??= import('./mock/server.ts').then((server) => ({ ...server, db: server.createDb() }));
  const { handle, db } = await sampleDb;
  await new Promise((done) => setTimeout(done, sampleSwitches.slow ? 2500 : 160));
  if (path === '/v1/admin/login') {
    sessionStorage.setItem(SAMPLE_SESSION, '1');
    return sampleAdmin as T;
  }
  if (path === '/v1/admin/logout') return sessionStorage.removeItem(SAMPLE_SESSION) as T;
  if (!sessionStorage.getItem(SAMPLE_SESSION)) throw new ApiError(401, 'signed_out', 'Please sign in.');
  if (path === '/v1/admin/me') return sampleAdmin as T;
  if (sampleSwitches.broken) throw new ApiError(500, 'server_error', 'Something went wrong. Please try again.');
  // Copied, so a screen can never change the data by accident.
  return structuredClone(handle(db, method, path, body instanceof FormData ? Object.fromEntries(body) : body)) as T;
}
