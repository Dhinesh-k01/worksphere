import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

let accessTokenMemory: string | null = null;
let csrfTokenMemory: string | null = null;
let refreshPromise: Promise<string | null> | null = null;
let onSessionExpired: (() => void) | null = null;

export const setAccessToken = (token: string | null) => {
  accessTokenMemory = token;
};

export const getAccessToken = (): string | null => accessTokenMemory;

export const setCsrfToken = (token: string | null) => {
  csrfTokenMemory = token;
};

export const getCsrfToken = (): string | null =>
  csrfTokenMemory || getCookieValue('ws_csrf_token');

export const setSessionExpiredHandler = (handler: (() => void) | null) => {
  onSessionExpired = handler;
};

const getCookieValue = (name: string): string | null => {
  const match = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`));
  return match ? decodeURIComponent(match[2]) : null;
};

export const apiClient = axios.create({
  baseURL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true,
});

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (accessTokenMemory) {
    config.headers.Authorization = `Bearer ${accessTokenMemory}`;
  }
  const csrfToken = csrfTokenMemory || getCookieValue('ws_csrf_token');
  if (csrfToken) {
    config.headers['X-CSRF-Token'] = csrfToken;
  }
  return config;
});

interface RetryableConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

const AUTH_BYPASS_PATHS = ['/auth/login', '/auth/register', '/auth/refresh'];

apiClient.interceptors.response.use(
  (response) => {
    const nextCsrf = response.data?.data?.csrfToken as string | undefined;
    if (nextCsrf) {
      setCsrfToken(nextCsrf);
    }
    return response;
  },
  async (error: AxiosError) => {
    const originalRequest = error.config as RetryableConfig | undefined;
    const status = error.response?.status;
    const url = originalRequest?.url ?? '';

    const shouldAttemptRefresh =
      status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !AUTH_BYPASS_PATHS.some((path) => url.includes(path));

    if (!shouldAttemptRefresh) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    try {
      if (!refreshPromise) {
        const csrfToken = csrfTokenMemory || getCookieValue('ws_csrf_token');
        refreshPromise = axios
          .post(
            `${baseURL}/auth/refresh`,
            {},
            {
              withCredentials: true,
              headers: csrfToken ? { 'X-CSRF-Token': csrfToken } : {},
            }
          )
          .then((res) => {
            const nextToken = res.data?.data?.accessToken as string | undefined;
            const nextCsrf = res.data?.data?.csrfToken as string | undefined;
            if (nextCsrf) {
              setCsrfToken(nextCsrf);
            }
            if (nextToken) {
              setAccessToken(nextToken);
              return nextToken;
            }
            return null;
          })
          .catch(() => null)
          .finally(() => {
            refreshPromise = null;
          });
      }

      const newToken = await refreshPromise;
      if (newToken) {
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return apiClient(originalRequest);
      }

      setAccessToken(null);
      onSessionExpired?.();
      return Promise.reject(error);
    } catch (refreshError) {
      setAccessToken(null);
      onSessionExpired?.();
      return Promise.reject(refreshError);
    }
  }
);
