import { io, Socket } from 'socket.io-client';
import { getAccessToken } from './api';

let socket: Socket | null = null;

const resolveSocketUrl = (): string => {
  const apiUrl = import.meta.env.VITE_API_BASE_URL as string | undefined;
  if (apiUrl && apiUrl.startsWith('http')) {
    return apiUrl.replace(/\/api\/v1\/?$/, '');
  }
  return window.location.origin;
};

export const connectSocket = (): Socket | null => {
  const token = getAccessToken();
  if (!token) return null;

  if (socket && socket.connected) {
    return socket;
  }

  socket = io(resolveSocketUrl(), {
    auth: { token },
    withCredentials: true,
    transports: ['websocket', 'polling'],
  });

  return socket;
};

export const getSocket = (): Socket | null => socket;

export const disconnectSocket = (): void => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};
