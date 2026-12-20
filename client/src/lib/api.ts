import { useCallback, useEffect, useState } from 'react';
import i18n from '../i18n';

/** An API failure, with the stable code and field details from the error envelope. */
export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

/** Calls /api with the session cookie and unwraps `{ success, data }`. */
export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    credentials: 'include',
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const json = (await res.json().catch(() => null)) as
    | { success: true; data: T }
    | { success: false; error: { message: string; code: string; details?: unknown } }
    | null;
  if (!json) throw new ApiError(res.status, 'BAD_RESPONSE', i18n.t('common.noServerData', { status: res.status }));
  if (!json.success) throw new ApiError(res.status, json.error.code, json.error.message, json.error.details);
  return json.data;
}

export const get = <T>(path: string) => api<T>('GET', path);
export const post = <T>(path: string, body?: unknown) => api<T>('POST', path, body ?? {});
export const put = <T>(path: string, body: unknown) => api<T>('PUT', path, body);
export const patch = <T>(path: string, body: unknown) => api<T>('PATCH', path, body);
export const del = <T>(path: string) => api<T>('DELETE', path);

/** Loads one GET endpoint for a screen, with loading, error and a reload function. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(Boolean(path));

  const load = useCallback(async () => {
    if (!path) return;
    setLoading(true);
    setError(null);
    try {
      setData(await get<T>(path));
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError(0, 'NETWORK', i18n.t('common.networkError')));
    } finally {
      setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    void load();
  }, [load]);

  return { data, error, loading, reload: load, setData };
}
