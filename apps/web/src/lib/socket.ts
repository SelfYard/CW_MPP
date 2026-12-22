import { io, type Socket } from 'socket.io-client';
import { getAccessToken, getStoredAuth } from './api';

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    socket = io({
      autoConnect: false,
      transports: ['websocket', 'polling'],
      auth: (cb) => {
        cb({ token: getAccessToken() ?? '' });
      },
    });

    socket.on('connect_error', async () => {
      const stored = getStoredAuth();
      if (!stored?.refreshToken) {
        return;
      }
      const response = await fetch('/api/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: stored.refreshToken }),
      });
      if (response.ok) {
        const data = await response.json();
        localStorage.setItem('latex-studio.auth', JSON.stringify({ ...stored, ...data }));
        socket?.disconnect();
        socket?.connect();
      }
    });
  }
  return socket;
}

export function connectSocket(): Socket {
  const instance = getSocket();
  if (!instance.connected) {
    instance.connect();
  }
  return instance;
}

export function disconnectSocket(): void {
  socket?.disconnect();
}
