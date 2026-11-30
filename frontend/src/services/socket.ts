import { io, Socket } from 'socket.io-client';
import { apiClient, getAccessToken } from './api';

let socket: Socket | null = null;

const resolveSocketUrl = (): string => {
  const apiUrl = import.meta.env.VITE_API_BASE_URL as string | undefined;
  if (apiUrl && apiUrl.startsWith('http')) {
    return apiUrl.replace(/\/api\/v1\/?$/, '');
  }
  return window.location.origin;
};

/**
 * Single authenticated socket per tab. The auth payload is a callback so every
 * (re)connection uses the latest access token; if the server rejects an
 * expired token we refresh it through the API client and reconnect.
 */
export const connectSocket = (): Socket | null => {
  if (!getAccessToken()) return null;
  if (socket) {
    if (!socket.connected && !socket.active) socket.connect();
    return socket;
  }

  socket = io(resolveSocketUrl(), {
    auth: (cb) => cb({ token: getAccessToken() }),
    withCredentials: true,
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10000,
  });

  let refreshing = false;
  socket.on('connect_error', async (err) => {
    if (refreshing || !/token|auth/i.test(err.message)) return;
    refreshing = true;
    try {
      // Any authenticated call triggers the refresh-token interceptor.
      await apiClient.get('/auth/me');
      socket?.connect();
    } catch {
      // Session expired: the API layer handles logout.
    } finally {
      refreshing = false;
    }
  });

  return socket;
};

export const getSocket = (): Socket | null => socket;

/** Joins an authorized room; resolves false when the server rejects access. */
export const joinRoom = (
  event: 'project:join' | 'chat:join',
  id: string
): Promise<boolean> =>
  new Promise((resolve) => {
    const s = socket;
    if (!s) {
      resolve(false);
      return;
    }
    s.timeout(5000).emit(event, id, (err: unknown, res?: { ok: boolean }) => {
      resolve(!err && Boolean(res?.ok));
    });
  });

export const leaveRoom = (event: 'project:leave' | 'chat:leave', id: string) => {
  socket?.emit(event, id);
};

export const disconnectSocket = (): void => {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
};
