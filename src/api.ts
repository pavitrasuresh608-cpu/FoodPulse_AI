import type {GlobalFilters} from './types';

export function buildFilterQuery(filters: GlobalFilters): string {
  const params = new URLSearchParams();
  (Object.keys(filters) as Array<keyof GlobalFilters>).forEach((key) => {
    const val = filters[key]?.trim();
    if (val && val !== 'All') {
      params.set(key, val);
    }
  });
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export async function apiRequest<T>(
  path: string,
  token: string | null,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(path, {...options, headers});
  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    if (contentType.includes('application/json')) {
      const errData = (await res.json()) as {error?: string};
      throw new Error(errData.error || `Request failed (${res.status})`);
    }
    throw new Error(`Request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

export async function downloadProtectedCsv(
  path: string,
  filename: string,
  token: string | null,
): Promise<void> {
  const headers = new Headers();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(path, {headers});
  if (!res.ok) {
    throw new Error('Failed to generate CSV report');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function formatINR(value: number): string {
  return `₹${Math.round(value || 0).toLocaleString('en-IN')}`;
}
