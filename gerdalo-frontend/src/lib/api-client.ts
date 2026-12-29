import { ApiResponse } from '@/types/auth';
import { PANEL_SIGN_IN_PATH, buildSignInUrl, getLocaleFromPathname, withLocalePrefix } from '@/lib/redirects';
import { API_ERROR_MESSAGES } from '@/lib/api-messages';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';

export class ApiError extends Error {
  constructor(
    public status: number,
    public message: string,
    public errors?: Record<string, string[]>,
    public code?: string,
    /** The whole body of a refused request, for refusals that carry more than a code. */
    public data?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface RequestOptions extends RequestInit {
  publicRequest?: boolean;
  requiresAuth?: boolean;
  disable401Redirect?: boolean;
  onHeaders?: (headers: Headers) => void;
}

const PUBLIC_AUTH_PATH =
  /\/v1\/(?:designer\/)?auth\/(otp\/|panel\/login|login|register|forgot-password|reset-password|email\/)/;

async function getAuthToken(): Promise<string | null> {
  if (typeof window !== 'undefined') {
    // Use dynamic import to avoid circular dependency
    const { authService } = await import('@/services/auth.service');
    return authService.getToken();
  }
  // Server: read from request cookies (next/headers)
  const { cookies } = await import('next/headers');
  return (await cookies()).get('auth_token')?.value ?? null;
}

export async function apiClient<T = any>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const { requiresAuth = false, publicRequest = false, disable401Redirect = false, headers = {}, body, onHeaders, ...restOptions } = options;

  const defaultHeaders: Record<string, string> = {
    Accept: 'application/json',
  };
  // Do not set Content-Type for FormData; browser sets multipart/form-data with boundary
  if (body != null && !(body instanceof FormData)) {
    defaultHeaders['Content-Type'] = 'application/json';
  }

  // Never attach a stale Bearer token to public auth endpoints (login would fail with "Token has expired").
  // Otherwise attach when present so callers that omit requiresAuth still authenticate.
  const token = publicRequest ? null : await getAuthToken();
  if (token && (requiresAuth || !PUBLIC_AUTH_PATH.test(endpoint))) {
    defaultHeaders['Authorization'] = `Bearer ${token}`;
  }

  const config: RequestInit = {
    ...restOptions,
    body,
    headers: {
      ...defaultHeaders,
      ...headers,
    },
  };

  try {
    const response = await fetch(`${API_URL}${endpoint}`, config);
    onHeaders?.(response.headers);
    if (response.status === 204) return undefined as T;
    const data: ApiResponse<T> = await response.json();

    if (!response.ok) {
      // Handle 401 Unauthorized - clear auth and redirect when we get 401 (token invalid/expired or missing)
      if (response.status === 401 && !disable401Redirect && typeof window !== 'undefined') {
        const { authService } = await import('@/services/auth.service');
        // Do not wipe a newer session if this request used an older Bearer token.
        if (!token || authService.getToken() === token) {
          authService.clearAuth();
          const locale = getLocaleFromPathname(window.location.pathname);
          if (window.location.pathname.startsWith("/grdl-pnl/")) {
            window.location.href = PANEL_SIGN_IN_PATH + "/?redirect=" + encodeURIComponent(window.location.pathname + window.location.search);
          } else {
            const path = window.location.pathname.replace(/^\/en(?=\/)/, "");
            window.location.href = withLocalePrefix(buildSignInUrl(path + window.location.search + window.location.hash), locale);
          }
        }
        return Promise.reject(new ApiError(401, API_ERROR_MESSAGES.sessionExpired, undefined, 'SESSION_EXPIRED'));
      }

      throw new ApiError(response.status, data.message || API_ERROR_MESSAGES.generic, (data as any).errors, (data as any).code, data);
    }

    return data as T;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    const isAbort =
      (error instanceof DOMException && error.name === 'AbortError') ||
      (typeof error === 'object' &&
        error !== null &&
        'name' in error &&
        (error as { name?: string }).name === 'AbortError');
    if (isAbort) {
      throw error;
    }

    // Network or other errors
    throw new ApiError(0, API_ERROR_MESSAGES.network, undefined, 'NETWORK_ERROR');
  }
}

export default apiClient;
